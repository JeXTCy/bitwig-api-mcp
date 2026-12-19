package de.jextcy.bitwigmcp;

import com.google.gson.*;
import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.*;

/** Networking never calls the Bitwig API. Only bounded messages cross threads. */
final class Network implements AutoCloseable {
    final ArrayBlockingQueue<JsonObject> commands=new ArrayBlockingQueue<>(64);
    final ArrayBlockingQueue<String> output=new ArrayBlockingQueue<>(256);
    final Gson json=new GsonBuilder().serializeNulls().create();
    volatile boolean running=true; volatile Socket client; ServerSocket server;
    void start(int port) throws IOException {
        server=new ServerSocket(); server.bind(new InetSocketAddress(InetAddress.getByName("127.0.0.1"),port),1);
        Thread worker=new Thread(this::accept,"Bitwig-MCP-network"); worker.setDaemon(true); worker.start();
    }
    void accept() {
        while(running) {
            Socket socket=null;Thread writer=null;
            try {
                socket=server.accept(); client=socket; socket.setTcpNoDelay(true); output.clear();commands.clear();
                Socket active=socket;writer=new Thread(() -> write(active),"Bitwig-MCP-writer"); writer.setDaemon(true); writer.start();
                BufferedReader reader=new BufferedReader(new InputStreamReader(socket.getInputStream(),StandardCharsets.UTF_8));
                StringBuilder line=new StringBuilder(); int next;
                while(running&&(next=reader.read())!=-1) {
                    if(next=='\n') {
                        JsonObject request=JsonParser.parseString(line.toString()).getAsJsonObject(); line.setLength(0);
                        if(!commands.offer(request)) emitResponse(request.get("id").getAsString(),Extension.error("BACKPRESSURE","Queue full"));
                    } else { line.append((char)next); if(line.length()>1024*1024) throw new IOException("Request too large"); }
                }
            } catch(Exception ignored) {}
            finally {client=null;commands.clear();if(socket!=null)try{socket.close();}catch(IOException ignored){}if(writer!=null)try{writer.join(1500);}catch(InterruptedException ignored){Thread.currentThread().interrupt();}output.clear();}
        }
    }
    void write(Socket socket) {
        try { BufferedWriter writer=new BufferedWriter(new OutputStreamWriter(socket.getOutputStream(),StandardCharsets.UTF_8)); while(running&&!socket.isClosed()) { String line=output.poll(1,TimeUnit.SECONDS); if(line!=null) {writer.write(line);writer.newLine();writer.flush();} } }
        catch(Exception ignored) {try{socket.close();}catch(IOException ignored2){}}
    }
    void emitResponse(String id,Object result) { emit(java.util.Map.of("id",id,"result",result),true); }
    void emit(Object message,boolean critical) {
        if(client==null) return;
        if(!output.offer(json.toJson(message))&&critical) {try{client.close();}catch(IOException ignored){}}
    }
    public void close() {running=false;try{if(client!=null)client.close();if(server!=null)server.close();}catch(IOException ignored){} }
}
