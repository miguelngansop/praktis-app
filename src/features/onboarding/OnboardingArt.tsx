import React from 'react';
import Svg, { Circle, Ellipse, G, Line, Path, Rect } from 'react-native-svg';

/**
 * Illustrations au trait de Bienvenue : un seul trait, ni fond ni aplat, la couleur de l'encre
 * vient du thème. Même vocabulaire que la marque (barres de voix, ondes).
 */
interface ArtProps {
  size: number;
  ink: string;
  accent: string;
}

const STROKE = 3.2;

function Frame({
  size,
  children,
  label,
}: {
  size: number;
  children: React.ReactNode;
  label: string;
}) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 200 200"
      accessibilityRole="image"
      accessibilityLabel={label}
    >
      {children}
    </Svg>
  );
}

/** Un buste de face : tête, cou, épaules. La bouche est laissée au dessin appelant. */
function Bust({ ink, x = 78 }: { ink: string; x?: number }) {
  return (
    <G stroke={ink} strokeWidth={STROKE} strokeLinecap="round" strokeLinejoin="round" fill="none">
      {/* tête */}
      <Path
        d={`M ${x - 30} 74 C ${x - 30} 40, ${x + 30} 40, ${x + 30} 74 C ${x + 30} 98, ${x + 16} 112, ${x} 112 C ${x - 16} 112, ${x - 30} 98, ${x - 30} 74 Z`}
      />
      {/* cheveux */}
      <Path d={`M ${x - 29} 70 C ${x - 22} 44, ${x + 4} 40, ${x + 29} 66`} />
      {/* yeux */}
      <Line x1={x - 12} y1={78} x2={x - 12} y2={84} />
      <Line x1={x + 12} y1={78} x2={x + 12} y2={84} />
      {/* cou + épaules */}
      <Path d={`M ${x - 10} 112 L ${x - 10} 128`} />
      <Path d={`M ${x + 10} 112 L ${x + 10} 128`} />
      <Path
        d={`M ${x - 62} 172 C ${x - 62} 140, ${x - 34} 128, ${x - 10} 128 L ${x + 10} 128 C ${x + 34} 128, ${x + 62} 140, ${x + 62} 172`}
      />
    </G>
  );
}

/** Trois ondes qui partent d'un point, vers la droite. */
function Waves({ ink, x, y, gap = 12 }: { ink: string; x: number; y: number; gap?: number }) {
  return (
    <G stroke={ink} strokeWidth={STROKE} strokeLinecap="round" fill="none">
      {[0, 1, 2].map((i) => {
        const r = 10 + i * gap;
        return (
          <Path
            key={i}
            d={`M ${x + r * 0.55} ${y - r * 0.85} A ${r} ${r} 0 0 1 ${x + r * 0.55} ${y + r * 0.85}`}
          />
        );
      })}
    </G>
  );
}

/** 1 — la promesse : une personne qui parle, avec assurance. */
export function PromiseArt({ size, ink, accent }: ArtProps) {
  return (
    <Frame size={size} label="Une personne qui parle avec assurance">
      <Bust ink={ink} x={76} />
      {/* bouche ouverte, sourire */}
      <Path
        d="M 66 96 Q 76 106 86 96 Q 76 100 66 96 Z"
        stroke={ink}
        strokeWidth={STROKE}
        strokeLinejoin="round"
        fill="none"
      />
      <Waves ink={accent} x={118} y={94} />
      {/* main ouverte, levée */}
      <G stroke={ink} strokeWidth={STROKE} strokeLinecap="round" strokeLinejoin="round" fill="none">
        <Path d="M 150 172 C 150 150, 152 138, 156 130 L 156 118 C 156 112, 164 112, 164 118 L 164 128" />
        <Path d="M 164 128 L 164 112 C 164 106, 172 106, 172 112 L 172 128" />
        <Path d="M 172 128 L 172 116 C 172 110, 180 110, 180 116 L 180 134" />
        <Path d="M 180 134 L 180 124 C 180 118, 188 118, 188 124 L 188 150 C 188 164, 178 172, 166 172" />
      </G>
    </Frame>
  );
}

/** 2 — le problème : les mots restent dans la tête. */
export function ProblemArt({ size, ink, accent }: ArtProps) {
  return (
    <Frame size={size} label="Une personne qui cherche ses mots">
      <Bust ink={ink} x={80} />
      {/* bouche fermée, hésitante */}
      <Path
        d="M 70 98 Q 80 96 90 99"
        stroke={ink}
        strokeWidth={STROKE}
        strokeLinecap="round"
        fill="none"
      />
      {/* petites bulles vers la pensée */}
      <G stroke={ink} strokeWidth={STROKE} fill="none">
        <Circle cx={114} cy={60} r={3.5} />
        <Circle cx={124} cy={46} r={5} />
      </G>
      {/* nuage de pensée */}
      <Path
        d="M 138 40 C 134 26, 152 20, 158 30 C 164 18, 186 22, 184 36 C 196 38, 196 56, 184 58 C 186 70, 166 74, 160 64 C 154 74, 134 70, 138 58 C 126 58, 126 42, 138 40 Z"
        stroke={ink}
        strokeWidth={STROKE}
        strokeLinejoin="round"
        fill="none"
      />
      {/* les mots emmêlés */}
      <Path
        d="M 146 46 C 152 36, 160 54, 166 44 C 170 38, 176 50, 172 54 C 166 60, 154 40, 150 54 C 148 60, 158 60, 164 52"
        stroke={accent}
        strokeWidth={2.6}
        strokeLinecap="round"
        fill="none"
      />
      {/* bulle de parole vide */}
      <Path
        d="M 128 92 L 166 92 C 174 92, 178 96, 178 104 L 178 114 C 178 122, 174 126, 166 126 L 140 126 L 126 136 L 130 126 L 128 126 C 120 126, 116 122, 116 114 L 116 104 C 116 96, 120 92, 128 92 Z"
        stroke={ink}
        strokeWidth={STROKE}
        strokeLinejoin="round"
        fill="none"
      />
      <Ellipse cx={147} cy={109} rx={2} ry={2} fill={ink} />
    </Frame>
  );
}

/** 3 — comment ça marche : le téléphone lit le texte, on écoute, on répète. */
export function HowArt({ size, ink, accent }: ArtProps) {
  const bars = [
    { x: 80, h: 18 },
    { x: 91, h: 38 },
    { x: 102, h: 58 },
    { x: 113, h: 32 },
    { x: 124, h: 18 },
  ];
  return (
    <Frame size={size} label="Un téléphone qui lit un texte à voix haute">
      <G stroke={ink} strokeWidth={STROKE} strokeLinecap="round" strokeLinejoin="round" fill="none">
        {/* téléphone */}
        <Rect x={62} y={30} width={82} height={148} rx={16} />
        <Line x1={92} y1={44} x2={114} y2={44} />
        <Line x1={96} y1={164} x2={110} y2={164} />
        {/* casque posé sur le coin */}
        <Path d="M 24 64 C 24 30, 74 30, 74 64" />
        <Rect x={18} y={60} width={12} height={22} rx={6} />
        <Rect x={68} y={60} width={12} height={22} rx={6} />
      </G>
      {/* la marque sur l'écran */}
      <G fill={accent}>
        {bars.map((b) => (
          <Rect key={b.x} x={b.x - 3} y={104 - b.h / 2} width={6} height={b.h} rx={3} />
        ))}
      </G>
      <Waves ink={ink} x={158} y={104} gap={11} />
    </Frame>
  );
}
