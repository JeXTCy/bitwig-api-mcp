import {readFile,readdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {refreshRequirements,renderRequirements} from './infrastructure-goal-requirements-core.mjs';
import assert from 'node:assert/strict';
const root=resolve(import.meta.dirname,'..'),local=p=>join(root,p),json=async p=>JSON.parse((await readFile(local(p),'utf8')).replace(/^\uFEFF/,''));
const file='docs/INFRASTRUCTURE_GOAL_REQUIREMENTS_20261011.json',existing=await json(file),matches=[];
for(const name of await readdir(local('docs')))if(/_RELEASE_PREPARED_\d{8}\.json$/.test(name)){const m=await json('docs/'+name);if(m.buildId===existing.buildId)matches.push({name,m});}
assert.equal(matches.length,1,'Current matrix must identify exactly one frozen release manifest');
const {name,m:manifest}=matches[0],prefix=name.replace('_RELEASE_PREPARED_','_CHECKPOINT_'),readbackName=name.replace('_RELEASE_PREPARED_','_FINAL_READBACK_'),offlineName=name.replace('_RELEASE_PREPARED_','_OFFLINE_');
const [attachmentBytes,checkpoint,readback,offline,inventory,comparison,catalog]=await Promise.all([readFile(existing.activeAttachment),json('docs/'+prefix),json('docs/'+readbackName),json('docs/'+offlineName),json('docs/LOCAL_TOOL_INVENTORY.json'),json('docs/REFERENCE_TOOL_COMPARISON.json'),json('docs/REFERENCE_REPOSITORY_REVIEW_CATALOG_20261012.json')]);
const report=refreshRequirements({existing,attachmentBytes,manifest,checkpoint,readback,offline,inventory,comparison,catalog,timestamp:new Date().toISOString()});
for(const section of report.sections)for(const p of section.evidence)await readFile(local(p));
const markdown=renderRequirements(report);
// All consistency and evidence checks finish before either output file is touched.
await writeFile(local(file),JSON.stringify(report,null,2)+'\n');await writeFile(local('docs/INFRASTRUCTURE_GOAL_REQUIREMENTS_20261011.md'),markdown);
console.log(JSON.stringify({status:'CURRENT_REQUIREMENTS_REFRESHED_WITH_EXISTING_EVIDENCE_PRESERVED',sections:report.sections.length,tools:report.tools,additionalToolsAtLeast:report.atLeastAdditionalTools,sourceContracts:report.referenceToolContractsReviewed,referenceUniqueTests:report.referenceTestNamesUnique,fullGoalComplete:false}));
