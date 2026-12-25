package br.com.tampinha.pdv;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Mostra o aplicativo guardado dentro do APK e liga o que a página não faz sozinha no Android. */
public class Principal extends Activity {
  private static final String CASA = "appassets.androidplatform.net";
  private static final int CAMERA = 1, ARQUIVO = 2;
  private WebView tela;
  private PermissionRequest pedidoCamera;
  private ValueCallback<Uri[]> escolha;
  private Rede rede;
  private final ExecutorService fila = Executors.newCachedThreadPool();
  private final Map<Integer, String> respostas = new ConcurrentHashMap<Integer, String>();

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    rede = new Rede(this);
    if (getResources().getConfiguration().smallestScreenWidthDp < 600) setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_USER_PORTRAIT);
    getWindow().getDecorView().setSystemUiVisibility(0x2000 | 0x10); // relógio e botões do Android escuros, sobre o fundo branco
    montar();
  }

  private void montar() {
    tela = new WebView(this);
    tela.setBackgroundColor(0xFFFFFFFF);
    setContentView(tela);
    WebSettings s = tela.getSettings();
    s.setJavaScriptEnabled(true); s.setDomStorageEnabled(true); s.setMediaPlaybackRequiresUserGesture(false);
    s.setAllowFileAccess(false); s.setAllowContentAccess(false); s.setTextZoom(100); s.setSupportZoom(false); s.setGeolocationEnabled(false);
    if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) WebView.setWebContentsDebuggingEnabled(true);
    tela.addJavascriptInterface(new Ponte(), "TampinhaApp");
    tela.setWebViewClient(new Paginas());
    tela.setWebChromeClient(new Janela());
    Matcher m = Pattern.compile("Chrome/(\\d+)").matcher(s.getUserAgentString());
    if (m.find() && Integer.parseInt(m.group(1)) < 114) {
      new AlertDialog.Builder(this).setTitle("Atualize o celular para continuar").setMessage("Na Play Store, atualize o \"Android System WebView\" e o \"Google Chrome\". Depois abra o Sistema-Disk de novo.").setPositiveButton("Certo", null).show();
    }
    tela.loadUrl("https://" + CASA + "/" + conexao(getIntent()));
  }
  /** Link sistemadisk://loja/#conectar=... aberto pela câmera do celular. */
  private String conexao(Intent i) {
    Uri u = i == null ? null : i.getData();
    String f = u == null ? null : u.getEncodedFragment();
    return f != null && f.matches("conectar=[\\w-]+") ? "#" + f : "";
  }
  @Override protected void onNewIntent(Intent i) {
    super.onNewIntent(i);
    String c = conexao(i);
    if (c.length() > 0) { setIntent(i); tela.loadUrl("https://" + CASA + "/" + c); }
  }

  private class Paginas extends WebViewClient {
    @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
      Uri u = r.getUrl();
      if (!CASA.equals(u.getHost())) return null;
      String p = u.getPath();
      if (p == null || p.equals("/") || p.isEmpty()) p = "/index.html";
      Map<String, String> h = new HashMap<String, String>();
      h.put("Cache-Control", "no-cache");
      try {
        if (p.contains("..")) throw new IOException();
        InputStream e = getAssets().open("app" + p);
        String t = tipo(p);
        return new WebResourceResponse(t, t.startsWith("text/") || t.contains("json") ? "utf-8" : null, 200, "OK", h, e);
      } catch (IOException e) { return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", h, new ByteArrayInputStream(new byte[0])); }
    }
    /* do Android 7 em diante */ public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
      if (CASA.equals(r.getUrl().getHost())) return false;
      fora(r.getUrl());
      return true;
    }
    /** Se o Android fechar a parte visual por falta de memória, abre de novo: a venda está guardada. */
    public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { v.destroy(); montar(); return true; }
  }
  private static String tipo(String p) {
    String e = p.substring(p.lastIndexOf('.') + 1);
    if (e.equals("html")) return "text/html";
    if (e.equals("js") || e.equals("mjs")) return "text/javascript";
    if (e.equals("css")) return "text/css";
    if (e.equals("svg")) return "image/svg+xml";
    if (e.equals("png")) return "image/png";
    if (e.equals("wasm")) return "application/wasm";
    if (e.equals("woff2")) return "font/woff2";
    if (e.equals("webmanifest")) return "application/manifest+json";
    if (e.equals("sql")) return "text/plain";
    return "application/octet-stream";
  }
  private void fora(Uri u) {
    if (!"https".equals(u.getScheme()) && !"tel".equals(u.getScheme())) return;
    try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (ActivityNotFoundException e) { /* nenhum aplicativo abre este link */ }
  }

  private class Janela extends WebChromeClient {
    @Override public void onPermissionRequest(final PermissionRequest r) {
      runOnUiThread(new Runnable() { @Override public void run() {
        boolean video = false;
        for (String x : r.getResources()) if (x.equals(PermissionRequest.RESOURCE_VIDEO_CAPTURE)) video = true;
        if (!video || !CASA.equals(r.getOrigin().getHost())) { r.deny(); return; }
        if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) { liberar(r); return; }
        pedidoCamera = r;
        requestPermissions(new String[] { Manifest.permission.CAMERA }, CAMERA);
      } });
    }
    @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> f, FileChooserParams p) {
      if (escolha != null) escolha.onReceiveValue(null);
      escolha = f;
      Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE);
      String[] a = p.getAcceptTypes();
      i.setType(a != null && a.length > 0 && a[0].startsWith("image/") ? "image/*" : "*/*");
      try { startActivityForResult(Intent.createChooser(i, "Escolher arquivo"), ARQUIVO); } catch (ActivityNotFoundException e) { escolha = null; return false; }
      return true;
    }
  }
  private void liberar(PermissionRequest r) { r.grant(new String[] { PermissionRequest.RESOURCE_VIDEO_CAPTURE }); }
  @Override public void onRequestPermissionsResult(int q, String[] p, int[] g) {
    if (q != CAMERA || pedidoCamera == null) return;
    if (g.length > 0 && g[0] == PackageManager.PERMISSION_GRANTED) liberar(pedidoCamera); else pedidoCamera.deny();
    pedidoCamera = null;
  }
  @Override protected void onActivityResult(int q, int r, Intent d) {
    if (q != ARQUIVO || escolha == null) return;
    escolha.onReceiveValue(r == RESULT_OK && d != null && d.getData() != null ? new Uri[] { d.getData() } : null);
    escolha = null;
  }

  /** O que a página chama como window.TampinhaApp. */
  private class Ponte {
    private File temp;
    private OutputStream saida;
    @JavascriptInterface public synchronized void salvarInicio() { try { if (saida != null) saida.close(); temp = new File(getCacheDir(), "salvar.tmp"); saida = new FileOutputStream(temp); } catch (IOException e) { saida = null; } }
    @JavascriptInterface public synchronized void salvarParte(String b64) { try { if (saida != null) saida.write(Base64.decode(b64, Base64.DEFAULT)); } catch (IOException e) { saida = null; } }
    @JavascriptInterface public synchronized boolean salvarFim(String nome, String tipo) {
      if (saida == null) return false;
      try {
        saida.close(); saida = null;
        OutputStream o; Uri u = null; ContentValues c = new ContentValues();
        if (Build.VERSION.SDK_INT >= 29) {
          c.put("_display_name", nome); c.put("mime_type", tipo.split(";")[0]); c.put("relative_path", Environment.DIRECTORY_DOWNLOADS); c.put("is_pending", 1);
          u = getContentResolver().insert(Uri.parse("content://media/external/downloads"), c);
          if (u == null) return false;
          o = getContentResolver().openOutputStream(u);
        } else {
          if (checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) { runOnUiThread(new Runnable() { @Override public void run() { requestPermissions(new String[] { Manifest.permission.WRITE_EXTERNAL_STORAGE }, 9); } }); return false; }
          File d = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS); d.mkdirs();
          o = new FileOutputStream(new File(d, nome));
        }
        InputStream e = new FileInputStream(temp); byte[] b = new byte[65536]; int n;
        while ((n = e.read(b)) > 0) o.write(b, 0, n);
        e.close(); o.close(); temp.delete();
        if (u != null) { c.clear(); c.put("is_pending", 0); getContentResolver().update(u, c, null, null); }
        return true;
      } catch (Exception e) { return false; }
    }
    // Os pedidos ao PC da loja correm por fora; a página é avisada pelo número e então busca a resposta.
    private void responder(final int id, String r) {
      respostas.put(id, r);
      runOnUiThread(new Runnable() { @Override public void run() { tela.evaluateJavascript("window.tampinhaResposta && tampinhaResposta(" + id + ")", null); } });
    }
    @JavascriptInterface public String resposta(int id) { return respostas.remove(id); }
    @JavascriptInterface public void pedir(final int id, final String fn, final String corpo, final int limite) { fila.execute(new Runnable() { @Override public void run() { responder(id, rede.pedir(fn, corpo, limite)); } }); }
    @JavascriptInterface public void procurar(final int id) { fila.execute(new Runnable() { @Override public void run() { responder(id, rede.procurar(3000).toString()); } }); }
    @JavascriptInterface public void apontar(String json) { rede.apontar(json); }
    @JavascriptInterface public String destino() { return rede.destino(); }
    /** Nas cópias automáticas ficam só as mais novas. Só enxerga (e só apaga) arquivos feitos por este aplicativo. */
    @JavascriptInterface public void limparCopias(String prefixo, int manter) {
      if (Build.VERSION.SDK_INT < 29 || !prefixo.startsWith("Sistema-Disk copia ")) return;
      Uri d = Uri.parse("content://media/external/downloads");
      Cursor c = getContentResolver().query(d, new String[] { "_id", "_display_name" }, "owner_package_name = ?", new String[] { getPackageName() }, "date_added DESC, _id DESC");
      if (c == null) return;
      int n = 0;
      while (c.moveToNext()) if (c.getString(1).startsWith(prefixo) && ++n > manter) try { getContentResolver().delete(ContentUris.withAppendedId(d, c.getLong(0)), null, null); } catch (SecurityException e) { /* não é deste aplicativo */ }
      c.close();
    }
    @JavascriptInterface public void imprimir() {
      runOnUiThread(new Runnable() { @Override public void run() {
        ((PrintManager) getSystemService(PRINT_SERVICE)).print("Sistema-Disk", tela.createPrintDocumentAdapter("Sistema-Disk"), new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build());
      } });
    }
    @JavascriptInterface public void compartilhar(final String texto) {
      runOnUiThread(new Runnable() { @Override public void run() { startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, texto), "Mandar recibo")); } });
    }
    @JavascriptInterface public void abrir(final String url) { runOnUiThread(new Runnable() { @Override public void run() { fora(Uri.parse(url)); } }); }
  }

  @Override public void onBackPressed() {
    tela.evaluateJavascript("!!(window.tampinhaVoltar && window.tampinhaVoltar())", new ValueCallback<String>() { @Override public void onReceiveValue(String v) { if (!"true".equals(v)) moveTaskToBack(true); } });
  }
  @Override protected void onPause() { super.onPause(); tela.onPause(); }
  @Override protected void onResume() { super.onResume(); tela.onResume(); }
}
