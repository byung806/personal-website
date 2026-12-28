import { memo } from 'react';
import s from './garden.module.css';

function Bloom({ index, color }: { index: number; color: string }) {
  switch (index < 7 ? index : (index - 6) % 7) {
    case 0:
    case 6:
      return <g fill={color}>
        <path d="M0 17Q-23 16-12-17Q-4-14 1 2Q5-14 12-17Q23 16 0 17"/>
        <path d="M0 17Q-14 11 0-19Q14 11 0 17" fill="#fff" opacity=".35"/>
      </g>;
    case 3:
      return <g fill={color}>{Array.from({length: 13},(_,i) => (
        <circle key={i} cx={i%2 ? -i*.33 : i*.33} cy={i*4-37} r={2+i*.3} opacity={i%2 ? 1 : .74}/>
      ))}</g>;
    case 4:
      return <g fill={color}>{Array.from({length: 18},(_,i) => (
        <g key={i} transform={`rotate(${i*137.5}) translate(0 ${Math.sqrt(i)*3.5})`}>
          <circle r="6" opacity={i%2 ? 1 : .83}/><circle r="4" fill="white" opacity={i%3*.16}/><circle r="1.4" fill="#fff9cc"/>
        </g>
      ))}</g>;
    default: {
      const violet = index % 7 === 2;
      const n = violet ? 5 : 12;
      return <g>{Array.from({length:n},(_,i) => (
        <ellipse key={i} transform={`rotate(${i*360/n})`} cy="-10" rx={violet?10:4.6} ry={violet?11:12}
          fill={i%2 ? color : `color-mix(in srgb,${color},white 32%)`} opacity={i%2 ? .93 : .83}/>
      ))}
        <circle r="7" fill={violet?'#4c4f8e':'#ffcf59'}/>
        {violet && [0,72,144,216,288].map(a=><circle key={a} cy="-8" r="1.3" fill="#fff5b1" transform={`rotate(${a})`}/>)}
      </g>;
    }
  }
}

export const Flower = memo(function Flower({ index, color, progress, className }: {
  index: number; color: string; progress: number; className?: string;
}) {
  const done = progress >= 1;
  const height = done ? 86+(index*13%19) : 25+Math.round(progress*25);
  return <svg viewBox="0 0 64 130" aria-hidden className={className} preserveAspectRatio="xMidYMax meet" overflow="visible">
    <g transform="translate(32 129)">
      <path d="M0 0V-100" stroke="var(--stem,#57956c)" strokeWidth="3.3" strokeLinecap="round"
        className={s.stem} style={{transform:`scaleY(${height/100})`}}/>
      <g className={s.leaves} style={{transform:`translateY(${-height*.38}px) scale(${done ? 1 : .67})`}}>
        <path fill="var(--stem,#57956c)" d="M0 0Q-19-1-23-14Q-8-16 0 0"/>
        <path fill="var(--leaf,#6ba77b)" d="M0 0Q19 0 23-12Q7-15 0 0"/>
      </g>
      <g className={s.head} style={{transform:`translateY(-${height}px)`}}>
        <g style={{opacity:done ? 0 : 1}} className={s.bud}>
          <path fill="var(--leaf,#6ba77b)" d="M0 5Q-13-3 0-17Q13-3 0 5"/>
          <path fill={color} d="M0-4Q-5-10 0-17Q5-10 0-4"/>
        </g>
        <g className={s.bloom} style={{opacity:done?1:0,transform:done?'none':'scale(.25) rotate(-30deg)'}}>
          <Bloom index={index} color={color}/>
        </g>
      </g>
    </g>
  </svg>;
});
