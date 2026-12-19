"""Offline synthetic GGUF/roundtrip tests; never reads a real model or network."""
import hashlib
import importlib.util
import io
import json
import pathlib
import struct
import tempfile
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
SPEC = importlib.util.spec_from_file_location('local_token_count', ROOT / 'drafts/normal-client-token-count-20261021/gguf_token_count.py')
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)

def string(value):
    data = value.encode('utf8')
    return struct.pack('<Q', len(data)) + data

def pair(key, kind, data):
    return string(key) + struct.pack('<I', kind) + data

def synthetic_file(directory, changes=None):
    from tokenizers.pre_tokenizers import ByteLevel
    tokens = sorted(ByteLevel.alphabet()) + ['ab']
    metadata = {'general.architecture': 'qwen3', 'tokenizer.ggml.model': 'gpt2', 'tokenizer.ggml.pre': 'qwen2', 'tokenizer.ggml.tokens': tokens, 'tokenizer.ggml.merges': ['a b']}
    metadata.update(changes or {})
    rows = []
    for key, value in metadata.items():
        if isinstance(value, str):
            rows.append(pair(key, 8, string(value)))
        else:
            rows.append(pair(key, 9, struct.pack('<IQ', 8, len(value)) + b''.join(string(v) for v in value)))
    # Tensor payload sentinel is never instantiated by the metadata reader.
    data = b'GGUF' + struct.pack('<IQQ', 3, 1, len(rows)) + b''.join(rows) + b'EXPLICIT_SYNTHETIC_TENSOR_SENTINEL'
    digest = hashlib.sha256(data).hexdigest()
    path = pathlib.Path(directory).resolve() / ('sha256-' + digest)
    path.write_bytes(data)
    return path, digest

def request(path, digest):
    body = {'tools': [{'name': 'ab'} for _ in range(191)], 'messages': [{'role': 'user', 'content': 'EXPLICIT_OFFLINE_TEXT'}]}
    return {'blobPath': str(path), 'expectedBlobSha256': digest, 'verifyFullBlobHash': True, 'texts': {'providerRequestJson': json.dumps(body, separators=(',', ':')), 'toolsJson': json.dumps(body['tools'], separators=(',', ':')), 'messagesJson': json.dumps(body['messages'], separators=(',', ':'))}}

class LocalGGUFTests(unittest.TestCase):
    def test_reads_only_metadata_and_checks_full_file_hash(self):
        with tempfile.TemporaryDirectory(prefix='gguf-token-test-') as d:
            path, digest = synthetic_file(d)
            metadata, result = MODULE.load_metadata(str(path), digest, True)
            self.assertEqual(metadata['general.architecture'], 'qwen3')
            self.assertLess(result['metadataBytes'], path.stat().st_size)
            self.assertTrue(result['fullBlobHashVerified'])
            self.assertEqual(result['tensorObjectsCreated'], 0)

    def test_real_existing_converter_counts_synthetic_json_with_exact_roundtrip(self):
        with tempfile.TemporaryDirectory(prefix='gguf-token-test-') as d:
            path, digest = synthetic_file(d)
            result = MODULE.measure(request(path, digest))
            self.assertEqual(result['status'], 'LOCAL_GGUF_BPE_TEXT_COUNTS_MEASURED')
            self.assertFalse(result['chatTemplateApplied'])
            self.assertFalse(result['promptFitVerified'])
            for item in result['measurements'].values():
                self.assertGreater(item['tokens'], 0)
                self.assertTrue(item['roundtripExact'])

    def test_missing_or_changed_blob_identity_fails(self):
        with tempfile.TemporaryDirectory(prefix='gguf-token-test-') as d:
            path, digest = synthetic_file(d)
            with self.assertRaisesRegex(ValueError, 'EXACT_LOCAL_BLOB'):
                MODULE.load_metadata(str(path), '0' * 64)
            with path.open('ab') as f:
                f.write(b'CHANGED')
            with self.assertRaisesRegex(ValueError, 'FULL_HASH_MISMATCH'):
                MODULE.load_metadata(str(path), digest, True)

    def test_truncated_metadata_is_rejected(self):
        with self.assertRaisesRegex(ValueError, 'TRUNCATED'):
            MODULE.MetadataReader(io.BytesIO(b'abc')).read(4)

    def test_global_metadata_byte_bound_is_checked_before_reading(self):
        with self.assertRaisesRegex(ValueError, 'METADATA_BOUND'):
            MODULE.MetadataReader(io.BytesIO()).read(MODULE.MAX_METADATA + 1)

    def test_excessive_string_length_is_rejected(self):
        reader = MODULE.MetadataReader(io.BytesIO(struct.pack('<Q', 1048577)))
        with self.assertRaisesRegex(ValueError, 'STRING_BOUND'):
            reader.string()

    def test_excessive_array_length_is_rejected(self):
        reader = MODULE.MetadataReader(io.BytesIO(struct.pack('<IQ', 8, 500001)))
        with self.assertRaisesRegex(ValueError, 'ARRAY_BOUND'):
            reader.value(9)

    def test_unsupported_metadata_type_is_rejected(self):
        with self.assertRaisesRegex(ValueError, 'TYPE_UNSUPPORTED'):
            MODULE.MetadataReader(io.BytesIO()).value(99)

    def test_wrong_architecture_or_pretokenizer_is_not_guessed(self):
        for changes in [{'general.architecture': 'qwen35'}, {'tokenizer.ggml.pre': 'other'}]:
            with tempfile.TemporaryDirectory(prefix='gguf-token-test-') as d:
                path, digest = synthetic_file(d, changes)
                metadata, _ = MODULE.load_metadata(str(path), digest)
                with self.assertRaisesRegex(ValueError, 'EXACT_QWEN3'):
                    MODULE.build_tokenizer(metadata)

    def test_duplicate_vocabulary_is_rejected(self):
        with tempfile.TemporaryDirectory(prefix='gguf-token-test-') as d:
            path, digest = synthetic_file(d, {'tokenizer.ggml.tokens': ['a', 'a']})
            metadata, _ = MODULE.load_metadata(str(path), digest)
            with self.assertRaisesRegex(ValueError, 'VOCAB_OR_MERGES'):
                MODULE.build_tokenizer(metadata)

    def test_incomplete_catalog_is_rejected(self):
        with tempfile.TemporaryDirectory(prefix='gguf-token-test-') as d:
            path, digest = synthetic_file(d)
            r = request(path, digest)
            body = json.loads(r['texts']['providerRequestJson'])
            body['tools'].pop()
            r['texts']['providerRequestJson'] = json.dumps(body)
            with self.assertRaisesRegex(ValueError, 'COMPLETE_PROVIDER_TOOLS'):
                MODULE.measure(r)

    def test_components_must_match_the_exact_provider_body(self):
        with tempfile.TemporaryDirectory(prefix='gguf-token-test-') as d:
            path, digest = synthetic_file(d)
            r = request(path, digest)
            r['texts']['messagesJson'] = '[]'
            with self.assertRaisesRegex(ValueError, 'TEXTS_DO_NOT_MATCH'):
                MODULE.measure(r)

if __name__ == '__main__':
    unittest.main(verbosity=2)
