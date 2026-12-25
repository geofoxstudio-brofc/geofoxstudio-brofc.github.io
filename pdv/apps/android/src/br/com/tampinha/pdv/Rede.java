package br.com.tampinha.pdv;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.util.Log;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.net.SocketTimeoutException;
import java.net.URL;
import java.security.MessageDigest;
import java.security.cert.CertificateException;
import java.security.cert.X509Certificate;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import javax.net.ssl.HostnameVerifier;
import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLSession;
import javax.net.ssl.TrustManager;
import javax.net.ssl.X509TrustManager;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** Fala com o PC da loja dentro do Wi-Fi: acha sozinho, confere que é ele mesmo (pela digital do certificado) e conversa cifrado. */
class Rede {
  private static final int PORTA = 47800;
  private final ConnectivityManager cm;
  private final SharedPreferences guardado;
  private volatile JSONObject destino;
  private volatile SSLContext tls;
  private volatile String tlsDe = "";
  private long procurei;

  Rede(Context c) {
    cm = (ConnectivityManager) c.getSystemService(Context.CONNECTIVITY_SERVICE);
    guardado = c.getSharedPreferences("rede", Context.MODE_PRIVATE);
    try { destino = new JSONObject(guardado.getString("destino", "")); } catch (JSONException e) { destino = null; }
  }
  String destino() { return destino == null ? "null" : destino.toString(); }
  /** {ip ou ips, porta, digital} */
  void apontar(String json) {
    try {
      JSONObject d = new JSONObject(json);
      if (!d.has("ips")) d.put("ips", new JSONArray().put(d.getString("ip")));
      if (!d.getString("digital").matches("[0-9a-f]{64}")) return;
      if (!d.has("ip")) d.put("ip", d.getJSONArray("ips").getString(0));
      guardar(d); synchronized (this) { procurei = 0; } // endereço novo: pode procurar já
    } catch (JSONException e) { /* endereço inválido: fica o de antes */ }
  }
  private void guardar(JSONObject d) { destino = d; guardado.edit().putString("destino", d.toString()).apply(); }

  /** Wi-Fi sem internet também serve: o Android às vezes manda tudo pelo 4G, então a conversa é presa ao Wi-Fi. */
  private Network wifi() {
    for (Network n : cm.getAllNetworks()) {
      NetworkCapabilities c = cm.getNetworkCapabilities(n);
      if (c != null && !c.hasTransport(NetworkCapabilities.TRANSPORT_VPN) && (c.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) || c.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET))) return n;
    }
    return null;
  }

  // ---------- achar o PC
  JSONArray procurar(int ms) {
    final Map<String, JSONObject> achados = Collections.synchronizedMap(new LinkedHashMap<String, JSONObject>());
    final long fim = System.currentTimeMillis() + ms;
    List<Thread> l = new ArrayList<Thread>();
    final Network w = wifi();
    for (int i = 0; i < 2; i++) {
      if (i == 0 && w == null) continue;
      final boolean pelo = i == 0;
      Thread t = new Thread() { @Override public void run() { perguntar(pelo ? w : null, fim, achados); } };
      t.start(); l.add(t);
    }
    for (Thread t : l) try { t.join(ms + 500); } catch (InterruptedException e) { break; }
    synchronized (achados) { return new JSONArray(achados.values()); }
  }
  private void perguntar(Network n, long fim, Map<String, JSONObject> achados) {
    DatagramSocket s = null;
    try {
      s = new DatagramSocket(); s.setBroadcast(true); s.setSoTimeout(150);
      if (n != null) n.bindSocket(s);
      Set<InetAddress> para = alvos();
      byte[] p = "TAMPINHA?1".getBytes("UTF-8"), b = new byte[2048];
      long proximo = 0;
      while (System.currentTimeMillis() < fim) {
        if (System.currentTimeMillis() >= proximo) {
          for (InetAddress a : para) try { s.send(new DatagramPacket(p, p.length, a, PORTA)); } catch (IOException e) { /* este endereço não existe nesta rede */ }
          proximo = System.currentTimeMillis() + 700;
        }
        try {
          DatagramPacket r = new DatagramPacket(b, b.length);
          s.receive(r);
          JSONObject j = new JSONObject(new String(r.getData(), 0, r.getLength(), "UTF-8"));
          if (!"tampinha".equals(j.optString("t")) || !j.optString("digital").matches("[0-9a-f]{64}")) continue;
          String ip = r.getAddress().getHostAddress();
          synchronized (achados) { // o mesmo PC pode ter dois endereços (cabo e Wi-Fi), e nem todos servem: ficam todos, com o que respondeu na frente
            JSONObject x = achados.get(j.getString("digital"));
            if (x == null) achados.put(j.getString("digital"), x = new JSONObject().put("nome", j.optString("nome")).put("ip", ip).put("ips", new JSONArray()).put("porta", j.getInt("porta")).put("digital", j.getString("digital")));
            Set<String> l = new LinkedHashSet<String>(); JSONArray ja = x.getJSONArray("ips"), dele = j.optJSONArray("ips");
            for (int i = 0; i < ja.length(); i++) l.add(ja.getString(i));
            l.add(ip);
            for (int i = 0; dele != null && i < dele.length() && i < 5; i++) if (dele.getString(i).matches("[0-9.]{7,15}")) l.add(dele.getString(i));
            x.put("ips", new JSONArray(l));
          }
          fim = Math.min(fim, System.currentTimeMillis() + 500);
        } catch (SocketTimeoutException e) { if (!achados.isEmpty()) fim = Math.min(fim, System.currentTimeMillis() + 300); } catch (JSONException e) { /* recado de outro programa */ }
      }
    } catch (IOException e) { /* sem rede */ } finally { if (s != null) s.close(); }
  }
  /** O recado geral e também um por um: há roteador que não deixa o geral passar. */
  private static Set<InetAddress> alvos() throws IOException {
    Set<InetAddress> l = new LinkedHashSet<InetAddress>();
    l.add(InetAddress.getByName("255.255.255.255"));
    for (NetworkInterface i : Collections.list(NetworkInterface.getNetworkInterfaces())) {
      if (i.isLoopback() || !i.isUp()) continue;
      for (InterfaceAddress e : i.getInterfaceAddresses()) {
        if (!(e.getAddress() instanceof Inet4Address) || !e.getAddress().isSiteLocalAddress()) continue;
        if (e.getBroadcast() != null) l.add(e.getBroadcast());
        byte[] b = e.getAddress().getAddress();
        for (int k = 1; k < 255; k++) l.add(InetAddress.getByAddress(new byte[] { b[0], b[1], b[2], (byte) k }));
      }
    }
    return l;
  }

  // ---------- pedir
  /** Devolve "situação\ntexto". Situação 0 = sem conexão com o PC. */
  String pedir(String fn, String corpo, int limite) {
    JSONObject d = destino;
    if (d == null || !fn.matches("\\w{1,60}")) return "0\n";
    try { return um(d, d.getString("ip"), fn, corpo, limite); } catch (IOException e) { Log.i("Tampinha", fn + ": " + e); /* tenta achar de novo */ } catch (JSONException e) { return "0\n"; }
    synchronized (this) {
      if (System.currentTimeMillis() - procurei < 10000) return "0\n";
      procurei = System.currentTimeMillis();
    }
    try {
      Set<String> l = new LinkedHashSet<String>();
      JSONArray a = procurar(1500), ips = d.getJSONArray("ips");
      for (int i = 0; i < a.length(); i++) if (a.getJSONObject(i).getString("digital").equals(d.getString("digital"))) { d = new JSONObject(d.toString()).put("porta", a.getJSONObject(i).getInt("porta")).put("ips", a.getJSONObject(i).getJSONArray("ips")); JSONArray n = a.getJSONObject(i).getJSONArray("ips"); for (int k = 0; k < n.length(); k++) l.add(n.getString(k)); }
      for (int i = 0; i < ips.length(); i++) l.add(ips.getString(i));
      String falhou = destino.getString("ip"); if (l.size() > 1 && l.remove(falhou)) l.add(falhou); // o que acabou de falhar fica por último
      for (String ip : l) try { String r = um(d, ip, fn, corpo, limite); guardar(new JSONObject(d.toString()).put("ip", ip)); return r; } catch (IOException e) { Log.i("Tampinha", fn + " de novo: " + e); /* próximo */ }
    } catch (JSONException e) { /* sem conexão */ }
    return "0\n";
  }
  private String um(JSONObject d, String ip, String fn, String corpo, int limite) throws IOException, JSONException {
    URL u = new URL("https", ip, d.getInt("porta"), "/rest/v1/rpc/" + fn);
    Network w = wifi();
    if (w != null) try { return abrir((HttpsURLConnection) w.openConnection(u), d, corpo, limite); } catch (SocketTimeoutException e) { throw e; } catch (IOException e) { Log.i("Tampinha", fn + " pelo Wi-Fi: " + e); /* o PC pode estar na internet compartilhada deste celular */ }
    return abrir((HttpsURLConnection) u.openConnection(), d, corpo, limite);
  }
  private String abrir(HttpsURLConnection c, JSONObject d, String corpo, int limite) throws IOException, JSONException {
    try {
      c.setSSLSocketFactory(tls(d.getString("digital")).getSocketFactory());
      c.setHostnameVerifier(new HostnameVerifier() { @Override public boolean verify(String h, SSLSession s) { return true; } }); // o endereço muda; quem identifica o PC é a digital
      c.setConnectTimeout(3000); c.setReadTimeout(Math.max(limite, 5000)); c.setUseCaches(false); c.setDoOutput(true); c.setRequestMethod("POST"); c.setRequestProperty("Content-Type", "application/json");
      byte[] b = corpo.getBytes("UTF-8"); c.setFixedLengthStreamingMode(b.length);
      OutputStream o = c.getOutputStream(); o.write(b); o.close();
      int s = c.getResponseCode();
      InputStream e = s >= 400 ? c.getErrorStream() : c.getInputStream();
      ByteArrayOutputStream r = new ByteArrayOutputStream(); byte[] p = new byte[32768]; int n;
      if (e != null) { while ((n = e.read(p)) > 0) r.write(p, 0, n); e.close(); }
      return s + "\n" + r.toString("UTF-8");
    } catch (RuntimeException e) { throw new IOException(e); }
  }
  /** Só aceita o certificado com a digital guardada: outro aparelho no Wi-Fi não consegue se passar pelo PC da loja. */
  private synchronized SSLContext tls(final String digital) throws IOException {
    if (tls != null && tlsDe.equals(digital)) return tls;
    try {
      SSLContext c = SSLContext.getInstance("TLS");
      c.init(null, new TrustManager[] { new X509TrustManager() {
        @Override public void checkClientTrusted(X509Certificate[] l, String t) throws CertificateException { throw new CertificateException(); }
        @Override public void checkServerTrusted(X509Certificate[] l, String t) throws CertificateException {
          try {
            StringBuilder h = new StringBuilder();
            for (byte x : MessageDigest.getInstance("SHA-256").digest(l[0].getEncoded())) h.append(String.format("%02x", x & 255));
            if (!h.toString().equals(digital)) throw new CertificateException("outro PC");
          } catch (java.security.NoSuchAlgorithmException e) { throw new CertificateException(e); }
        }
        @Override public X509Certificate[] getAcceptedIssuers() { return new X509Certificate[0]; }
      } }, null);
      tls = c; tlsDe = digital;
      return c;
    } catch (java.security.GeneralSecurityException e) { throw new IOException(e); }
  }
}
