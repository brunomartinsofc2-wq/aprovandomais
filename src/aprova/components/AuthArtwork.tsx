import type { ReactElement } from "react";

export function AuthArtwork(): ReactElement {
  return (
    <svg
      className="auth-artwork"
      viewBox="0 0 1600 900"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="auth-space-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#061054" />
          <stop offset="0.52" stopColor="#08279b" />
          <stop offset="1" stopColor="#174bd8" />
        </linearGradient>
        <linearGradient id="auth-suit" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f7fbff" />
          <stop offset="0.5" stopColor="#a9c8ff" />
          <stop offset="1" stopColor="#517bea" />
        </linearGradient>
        <linearGradient id="auth-visor" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#102374" />
          <stop offset="0.65" stopColor="#020c42" />
          <stop offset="1" stopColor="#1d49bd" />
        </linearGradient>
        <radialGradient id="auth-moon" cx="35%" cy="25%" r="80%">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.7" stopColor="#dceaff" />
          <stop offset="1" stopColor="#86aaff" />
        </radialGradient>
      </defs>

      <path d="M0 0h1600v900H0z" fill="url(#auth-space-bg)" />
      <path d="M-130 796C290 650 596 1015 1090 756c251-131 405-330 636-221v365H0Z" fill="#eff6ff" opacity=".96" />
      <path d="M-60 815C340 670 652 979 1104 738c260-138 431-303 595-190" fill="none" stroke="#1d48d2" strokeWidth="12" />
      <path d="M-80 90 C340 -100 920 20 1160 80 C1500 150 1580 -30 1520 170 C1450 390 1100 530 878 753" fill="none" stroke="#6c8eff" strokeWidth="7" opacity=".72" />
      <path d="M428 930C648 674 1049 716 1402 389c133-123 186-230 126-291" fill="none" stroke="#c8f51e" strokeWidth="5" opacity=".85" />
      <path d="M1035 910c169-97 360-116 591-174" fill="none" stroke="#c8f51e" strokeWidth="4" opacity=".8" />

      <g transform="translate(35 -84) rotate(18)">
        <circle cx="80" cy="80" r="174" fill="url(#auth-moon)" />
        <g fill="#1236b5" stroke="#7397f4" strokeWidth="8">
          <circle cx="10" cy="16" r="40" /><circle cx="112" cy="-6" r="22" />
          <circle cx="146" cy="78" r="43" /><circle cx="30" cy="119" r="28" />
          <circle cx="-60" cy="70" r="19" /><circle cx="94" cy="169" r="35" />
          <circle cx="196" cy="10" r="17" /><circle cx="-29" cy="-34" r="25" />
        </g>
      </g>
      <g transform="translate(-82 820) rotate(-12)">
        <circle cx="210" cy="210" r="202" fill="url(#auth-moon)" />
        <g fill="#1236b5" stroke="#7397f4" strokeWidth="9">
          <circle cx="112" cy="120" r="45" /><circle cx="245" cy="86" r="28" />
          <circle cx="306" cy="186" r="56" /><circle cx="152" cy="248" r="30" />
          <circle cx="55" cy="225" r="20" /><circle cx="252" cy="314" r="38" />
          <circle cx="358" cy="82" r="18" /><circle cx="81" cy="341" r="32" />
        </g>
      </g>
      <g transform="translate(1500 838)">
        <circle r="92" fill="url(#auth-moon)" />
        <g fill="#1236b5" stroke="#7397f4" strokeWidth="5">
          <circle cx="-30" cy="-25" r="24" /><circle cx="35" cy="-6" r="16" />
          <circle cx="20" cy="43" r="25" /><circle cx="-54" cy="42" r="13" />
        </g>
      </g>

      <g fill="#c8f51e">
        <path d="M304 40q0 22 22 22-22 0-22 22 0-22-22-22 22 0 22-22Z" />
        <path d="M899 96q0 30 30 30-30 0-30 30 0-30-30-30 30 0 30-30Z" />
        <path d="M958 65q0 13 13 13-13 0-13 13 0-13-13-13 13 0 13-13Z" />
        <path d="M670 625q0 28 28 28-28 0-28 28 0-28-28-28 28 0 28-28Z" />
      </g>
      <g fill="#6e8fff" opacity=".55">
        <circle cx="1370" cy="85" r="3" /><circle cx="1388" cy="85" r="3" /><circle cx="1406" cy="85" r="3" /><circle cx="1424" cy="85" r="3" /><circle cx="1442" cy="85" r="3" />
        <circle cx="1370" cy="103" r="3" /><circle cx="1388" cy="103" r="3" /><circle cx="1406" cy="103" r="3" /><circle cx="1424" cy="103" r="3" /><circle cx="1442" cy="103" r="3" />
        <circle cx="1370" cy="121" r="3" /><circle cx="1388" cy="121" r="3" /><circle cx="1406" cy="121" r="3" /><circle cx="1424" cy="121" r="3" /><circle cx="1442" cy="121" r="3" />
        <circle cx="12" cy="525" r="3" /><circle cx="30" cy="525" r="3" /><circle cx="48" cy="525" r="3" /><circle cx="66" cy="525" r="3" /><circle cx="84" cy="525" r="3" />
        <circle cx="12" cy="543" r="3" /><circle cx="30" cy="543" r="3" /><circle cx="48" cy="543" r="3" /><circle cx="66" cy="543" r="3" /><circle cx="84" cy="543" r="3" />
      </g>

      <g transform="translate(656 168) rotate(-18 240 230)">
        <path d="M192 153 283 177l29 175-135 35-69-153z" fill="#2452c5" stroke="#061455" strokeWidth="9" />
        <rect x="236" y="169" width="88" height="168" rx="28" fill="#5c83e8" stroke="#07175c" strokeWidth="9" />
        <path d="m257 184 44 10 8 48-48-9z" fill="#c8f51e" opacity=".85" />
        <path d="M137 197c34-38 112-40 148 6l18 134c-37 47-135 49-177 5z" fill="url(#auth-suit)" stroke="#07175c" strokeWidth="10" />
        <path d="M144 252c42 25 107 25 150-2M137 294c49 27 112 24 162-3M146 335c44 19 101 18 143-2" fill="none" stroke="#315dcc" strokeWidth="13" />
        <path d="m161 213 100-10 9 57-104 9z" fill="#123eaa" stroke="#07175c" strokeWidth="7" />
        <rect x="178" y="222" width="36" height="24" rx="5" fill="#c8f51e" />
        <circle cx="239" cy="234" r="10" fill="#8eb0ff" />
        <path d="M167 343 145 452l60 22 49-116z" fill="url(#auth-suit)" stroke="#07175c" strokeWidth="10" />
        <path d="m239 355 33 112 62-17-19-120z" fill="url(#auth-suit)" stroke="#07175c" strokeWidth="10" />
        <path d="m146 410 70 22M275 415l55-17" fill="none" stroke="#315dcc" strokeWidth="12" />
        <path d="m140 448-20 47c-4 16 23 29 50 25l42-8-8-51z" fill="#7599f1" stroke="#07175c" strokeWidth="10" />
        <path d="m276 457 3 52c2 19 32 20 55 4l25-18-29-43z" fill="#7599f1" stroke="#07175c" strokeWidth="10" />

        <path d="M137 220C86 245 54 298 20 343l52 39c50-40 88-75 112-116z" fill="url(#auth-suit)" stroke="#07175c" strokeWidth="10" />
        <path d="M105 258c22 15 40 32 50 52M72 294c20 13 36 28 47 46" fill="none" stroke="#315dcc" strokeWidth="12" />
        <path d="M28 329C-3 344-27 382-42 406-12 434-29 446-2 420l45-39z" fill="url(#auth-suit)" stroke="#07175c" strokeWidth="9" />
        <path d="m-22 369 67 44M-38 392l63 39" stroke="#315dcc" strokeWidth="9" />
        <path d="M286 220c57 35 79 79 91 128l-57 18c-18-48-35-74-65-94z" fill="url(#auth-suit)" stroke="#07175c" strokeWidth="10" />
        <path d="M323 277c-21 8-38 21-47 35M348 313c-21 5-38 14-51 27" fill="none" stroke="#315dcc" strokeWidth="12" />
        <path d="m326 346-9 65c-2 22 33 27 44 7l25-43c12-23-12-39-31-24l1-19z" fill="url(#auth-suit)" stroke="#07175c" strokeWidth="9" />

        <circle cx="207" cy="125" r="116" fill="url(#auth-suit)" stroke="#07175c" strokeWidth="11" />
        <circle cx="207" cy="125" r="91" fill="url(#auth-visor)" stroke="#315dcc" strokeWidth="10" />
        <path d="M140 89c22-42 71-59 111-37-48 3-81 26-99 64z" fill="#8fb4ff" opacity=".5" />
        <path d="M132 168c38 34 100 41 148 9" fill="none" stroke="#254da8" strokeWidth="8" />
        <rect x="96" y="95" width="31" height="72" rx="14" fill="#648cef" stroke="#07175c" strokeWidth="8" />
        <rect x="290" y="93" width="31" height="74" rx="14" fill="#648cef" stroke="#07175c" strokeWidth="8" />
        <path d="M171 22 184 2h54l18 20" fill="#557ee2" stroke="#07175c" strokeWidth="8" />
        <path d="M207 102q0 18 18 18-18 0-18 18 0-18-18-18 18 0 18-18Z" fill="#c8f51e" />
        <path d="m149 190 10 30 100-4 8-31" fill="#173c9d" stroke="#07175c" strokeWidth="8" />
        <path d="m167 202 15 7 60-3" fill="none" stroke="#c8f51e" strokeWidth="6" />
      </g>

      <g transform="translate(786 824) rotate(-18)">
        <path d="m0 20 42-38 60 7 26 45-39 47-62-4z" fill="#6790ee" stroke="#123cae" strokeWidth="8" />
        <path d="m42-18 17 42-59 17 17 36 42-20 30 24 39-47-35-13 9-32z" fill="#b8d0ff" opacity=".8" />
      </g>
    </svg>
  );
}
