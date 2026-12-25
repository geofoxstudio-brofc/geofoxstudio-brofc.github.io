package android.webkit;

/** Só para compilar com o android.jar antigo: no celular vale a classe do próprio Android 8 ou mais novo. Não entra no APK. */
public abstract class RenderProcessGoneDetail {
  public abstract boolean didCrash();
  public abstract int rendererPriorityAtExit();
}
