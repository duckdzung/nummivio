export function reportChartColors(ids:readonly string[],palette:readonly string[]) {
  const ordered=[...ids].sort();
  const colors=new Map<string,string>();
  const available=new Set(palette);
  // Reserve each preferred color before assigning substitutes for collisions.
  for(const id of ordered){
    let hash=0;
    for(let i=0;i<id.length;i++)hash=(hash*31+id.charCodeAt(i))>>>0;
    const preferred=palette[hash%palette.length];
    if(available.delete(preferred))colors.set(id,preferred);
  }
  const unused=[...available];
  let next=0;
  for(const id of ordered){
    if(colors.has(id))continue;
    // shortcut: reuse colors beyond the palette size; group slices if large charts need unique keys.
    colors.set(id,unused[next]??palette[(next-unused.length)%palette.length]);
    next++;
  }
  return colors;
}
