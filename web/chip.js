// Isometric chip package drawn on the same two axes as the surrounding traces.
export function chip() {
  const repeat = (count, draw) => Array.from({length: count}, (_, i) => draw(i)).join('')
  const plane = (y, content) => `<g transform="translate(292 ${y}) matrix(1 .49 -1 .49 0 0)">${content}</g>`
  const square = (r, fill, stroke = 'none', sw = 1) => `<rect x="-${r}" y="-${r}" width="${r * 2}" height="${r * 2}" rx="2" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`
  const rotate = draw => repeat(4, i => `<g transform="rotate(${i * 90})">${draw(i)}</g>`)
  const layer = (y, r, h, top, left, right, extra = '') => {
    const w = r * 2, dy = w * .49
    return `<g transform="translate(292 ${y})">
      <path fill="${left}" d="M-${w} 0 l${w} ${dy}v${h}l-${w} -${dy}Z"/>
      <path fill="${right}" d="M${w} 0 l-${w} ${dy}v${h}l${w} -${dy}Z"/></g>${plane(y, square(r,top) + extra)}`
  }
  const traces = rotate(side => repeat(13, i => {
    const x = i * 9 - 54, end = 142 + (i * 37 + side * 17) % 116, turn = 18 + (i - 6) ** 2 * .9
    const color = [2, 7, 11].includes(i) ? '#fa7031' : '#96999f'
    return `<g stroke="${color}" stroke-width="${color === '#fa7031' ? 1.15 : .68}" opacity="${color === '#fa7031' ? .93 : .58}">
      <path d="M${x} 22V${80 + turn / 2}l${x < 0 ? -turn : turn} ${turn}V${end}" fill="none"/>
      <circle cx="${x + (x < 0 ? -turn : turn)}" cy="${end}" r="2" fill="${i % 2 ? color : '#fff'}"/></g>`
  }))
  const connectors = (r, n, color) => rotate(() => repeat(n, i =>
    `<rect x="${(i - n / 2) * ((2 * r - 12) / n)}" y="${r - 6}" width="1.55" height="5" fill="${color}"/>`))
  const substrate = square(68,'none','#93979d',1.2) + connectors(67, 37, '#e0ddd5') +
    square(60,'#353941','#60666f') + rotate(() => repeat(5, i =>
    `<path d="M${-54 + i * 23} 48h17v8h-17z" fill="#181c22" stroke="#777a80"/>
    <path d="M${-54 + i * 23} 49h17" stroke="#a7aaa8"/>`))
  const tracesOnChip = rotate(() => repeat(16, i =>
    `<path d="M${i * 4 - 30} 27v8l${i - 7} 9v6" stroke="#ffdec5" opacity=".75" fill="none"/>`))
  const die = square(45,'none','#8c9196',.65) + connectors(44, 25, '#9da2a8') +
    square(38,'#202329','#111319') + square(36,'url(#silicon)','#8a8e94',.7) +
    rotate(() => repeat(6, i => `<g transform="translate(${i * 9 - 33} 21)">
      <rect width="7.4" height="12" fill="${i === 4 ? '#ff7432' : '#595e64'}"/>
      <path d="M1 2h5M1 4h5M1 6h5M1 8h5M1 10h5" stroke="#272b30" stroke-width=".8"/></g>`)) +
    square(19,'#191c20','#7e838a',.65) + square(16,'#32373d','#16181a') +
    `<g fill="#ff6824"><path d="M-11 -10h6v20h-6zM-3 -10h6v20h-6zM5 -10h6v20H5z"/></g>`
  return `<svg viewBox="0 0 540 272" fill="none" aria-hidden="true" class="chip">
    <defs>
      <linearGradient id="silicon" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#454b53"/><stop offset="1" stop-color="#1b1d21"/></linearGradient>
      <linearGradient id="heat" x1="0" y1="0" x2=".8" y2="1"><stop stop-color="#ffaf65"/><stop offset="1" stop-color="#ff5714"/></linearGradient>
      <filter id="soft" x="-40%" y="-60%" width="185%" height="240%"><feGaussianBlur stdDeviation="8"/></filter>
      <pattern id="dots" width="17" height="8.33" patternUnits="userSpaceOnUse"><circle fill="#a5a8a9" r=".8" cx="1" cy="1"/><circle fill="#a5a8a9" r=".8" cx="9.5" cy="5.17"/></pattern>
      <radialGradient id="fade"><stop offset=".45" stop-color="white"/><stop offset="1" stop-color="white" stop-opacity="0"/></radialGradient>
      <mask id="feather"><ellipse cx="288" cy="142" rx="297" ry="188" fill="url(#fade)"/></mask>
    </defs>
    <g mask="url(#feather)"><path fill="url(#dots)" opacity=".72" d="M0 0h540v272H0z"/>${plane(158, traces)}</g>
    <g filter="url(#soft)" opacity=".27">${plane(178,square(69,'#36383b'))}</g>
    ${layer(162,69,9,'#282b2f','#373a41','#15191c',substrate)}
    ${layer(153,55,7,'#212327','#686d75','#37393e',connectors(54,31,'#b8b8b1'))}
    ${layer(146,49,7,'#33363b','#212427','#0c0f13',square(43,'#101114','#494d53'))}
    ${plane(119,rotate(() => repeat(13,i => `<path d="M${i*7-42} 45l14 14" stroke="#ff742f" stroke-dasharray="2 2" opacity=".7"/>`)))}
    ${layer(112,58,7,'url(#heat)','#ff6421','#e4470e',square(56,'none','#fff0c7',.9) + tracesOnChip)}
    ${layer(108,40,4,'#e4490e','#cc3706','#992604')}
    <g stroke="#94999d" stroke-dasharray="3 4"><path d="M200 69v46M384 69v46M292 114v43M155 162v-48M430 162v-48"/></g>
    ${layer(74,44,8,'#454952','#202327','#111214',connectors(43,25,'#c3c3c5'))}
    ${layer(63,47,10,'url(#silicon)','#52575e','#23272c',die)}
    ${repeat(2,i => `<path d="M${i ? 188 : 427} ${i ? 91 : 93}h8m-4 -4v8" stroke="#ff6220" stroke-width="1.5"/>`)}
  </svg>`
}
