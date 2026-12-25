/** تشخیص پشتیبانی WebGL2 */
export function hasWebGL2(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (!("WebGL2RenderingContext" in window)) return false;
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2");
    if (!gl) return false;
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return true;
  } catch {
    return false;
  }
}
