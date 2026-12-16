// Save static canvas pixels outside the graphics context. Rebuilding from these
// copies also works offline and after the original asset session has closed.
const snapshots=new WeakMap();
function restore(event){
  const canvas=event.currentTarget,pixels=snapshots.get(canvas);
  if(pixels)canvas.getContext('2d').putImageData(pixels,0,0);
}
export function retainPixels(canvas){
  const c=canvas.getContext('2d');
  if(c.isContextLost?.())return;
  try {
    snapshots.set(canvas,c.getImageData(0,0,canvas.width,canvas.height));
    canvas.addEventListener('contextrestored',restore);
  } catch { /* A cross-origin custom image can still be displayed. */ }
}
