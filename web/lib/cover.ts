export function coverStyle(seed: string): React.CSSProperties {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) % 360;
  const a = hash;
  const b = (hash + 48) % 360;
  return {
    background: `linear-gradient(155deg, hsl(${a} 34% 78%) 0%, hsl(${b} 30% 62%) 58%, hsl(${(b + 18) % 360} 32% 48%) 100%)`,
  };
}

export function coverInk(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) % 360;
  return "rgba(28, 20, 26, 0.82)";
}
