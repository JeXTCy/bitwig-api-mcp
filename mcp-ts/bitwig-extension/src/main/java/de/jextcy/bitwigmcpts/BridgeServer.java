package de.jextcy.bitwigmcpts;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import java.util.function.Consumer;

/**
 * Local TCP server (127.0.0.1 only) speaking newline-delimited JSON.
 * All socket I/O runs on its own daemon threads; the Bitwig thread only touches the two queues
 * (non-blocking offer/poll), so it never blocks on the network.
 */
final class BridgeServer {
    private static final int MAX_LINE_CHARS = 1024 * 1024;

    final ConcurrentLinkedQueue<String> inbound = new ConcurrentLinkedQueue<>();
    private final BlockingQueue<String> outbound = new LinkedBlockingQueue<>(10_000);
    private final int basePort;
    private int port = -1;
    static final int PORT_RANGE = 10;
    private final Consumer<String> log;
    private final Runnable onClientConnected;
    private volatile boolean running;
    private volatile Socket client;
    private ServerSocket serverSocket;
    private Thread acceptThread;

    BridgeServer(int port, Consumer<String> log, Runnable onClientConnected) {
        this.basePort = port;
        this.log = log;
        this.onClientConnected = onClientConnected;
    }

    /**
     * Binds the first free port of basePort..basePort+9, so a second extension instance (for example after a
     * reload that overlaps the old one) does not fail outright; host.info / project.get tell the client which
     * project it reached. Whether Bitwig runs one instance per open project is not verified.
     */
    void start() throws IOException {
        IOException last = null;
        for (int candidate = basePort; candidate < basePort + PORT_RANGE; candidate++) {
            ServerSocket socket = new ServerSocket();
            try {
                socket.setReuseAddress(false);
                socket.bind(new InetSocketAddress(InetAddress.getLoopbackAddress(), candidate));
                serverSocket = socket;
                port = candidate;
                break;
            } catch (IOException e) {
                last = e;
                socket.close();
            }
        }
        if (serverSocket == null) throw last != null ? last : new IOException("no free bridge port");
        running = true;
        acceptThread = new Thread(this::acceptLoop, "mcp-ts-bridge-accept");
        acceptThread.setDaemon(true);
        acceptThread.start();
    }

    int port() {
        return port;
    }

    boolean hasClient() {
        Socket socket = client;
        return socket != null && !socket.isClosed();
    }

    /** Non-blocking; drops the message if no client is connected or the queue is full. */
    void send(String line) {
        if (hasClient()) outbound.offer(line);
    }

    void stop() {
        running = false;
        closeClient();
        try {
            if (serverSocket != null) serverSocket.close();
        } catch (IOException ignored) {
            // closing anyway
        }
    }

    private void closeClient() {
        Socket socket = client;
        client = null;
        outbound.clear();
        if (socket != null) {
            try { socket.close(); } catch (IOException ignored) { /* already closed */ }
        }
    }

    private void acceptLoop() {
        while (running) {
            try {
                Socket socket = serverSocket.accept();
                if (!socket.getInetAddress().isLoopbackAddress()) { socket.close(); continue; }
                closeClient();
                socket.setTcpNoDelay(true);
                client = socket;
                Thread writer = new Thread(() -> writeLoop(socket), "mcp-ts-bridge-writer");
                writer.setDaemon(true);
                writer.start();
                log.accept("MCP TS bridge: client connected");
                onClientConnected.run();
                readLoop(socket);
            } catch (IOException e) {
                if (running) log.accept("MCP TS bridge: accept/read error " + e.getMessage());
            } finally {
                if (running) closeClient();
            }
        }
    }

    private void readLoop(Socket socket) throws IOException {
        BufferedReader reader = new BufferedReader(new InputStreamReader(socket.getInputStream(), StandardCharsets.UTF_8));
        StringBuilder line = new StringBuilder();
        int c;
        while (running && (c = reader.read()) != -1) {
            if (c == '\n') {
                String text = line.toString().trim();
                line.setLength(0);
                if (!text.isEmpty()) inbound.offer(text);
            } else {
                line.append((char) c);
                if (line.length() > MAX_LINE_CHARS) throw new IOException("line too long");
            }
        }
    }

    private void writeLoop(Socket socket) {
        try {
            OutputStream out = socket.getOutputStream();
            while (running && client == socket) {
                String message = outbound.poll(250, TimeUnit.MILLISECONDS);
                if (message == null) continue;
                out.write((message + "\n").getBytes(StandardCharsets.UTF_8));
                out.flush();
            }
        } catch (IOException | InterruptedException e) {
            if (running) log.accept("MCP TS bridge: write error " + e.getMessage());
        }
    }
}
