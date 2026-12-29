import React from 'react';

export type CourtyardMood = 'morning' | 'afternoon' | 'evening' | 'night' | 'rain';

interface CourtyardPalette {
  skyTop: string;
  skyMid: string;
  skyBottom: string;
  groundTop: string;
  groundBottom: string;
  celestial: string;
  celestialGlow: string;
  isNight: boolean;
  cloudMain: string;
  cloudShade: string;
  farRidge: string;
  roofWall: string;
  roofWallShade: string;
  roofTile: string;
  roofTileShade: string;
  windowGlow: string | null;
  treeBack: string;
  treeMid: string;
  treeFront: string;
  trunk: string;
  wallBand: string;
  wallCap: string;
  grassBand: string;
  grassTuft: string;
  stoneBase: string;
  stoneTile: string;
  stoneShade: string;
}

const COURTYARD_PALETTES: Record<CourtyardMood, CourtyardPalette> = {
  morning: {
    skyTop: '#a8cee0',
    skyMid: '#cadfd9',
    skyBottom: '#e5e7cf',
    groundTop: '#a7b685',
    groundBottom: '#8c9b6e',
    celestial: '#fff4cb',
    celestialGlow: 'rgba(255, 244, 203, 0.28)',
    isNight: false,
    cloudMain: '#f2f0e4',
    cloudShade: '#dce1d6',
    farRidge: '#bfd0bc',
    roofWall: '#d6c6aa',
    roofWallShade: '#bfb094',
    roofTile: '#b77f67',
    roofTileShade: '#9c6751',
    windowGlow: null,
    treeBack: '#7b926a',
    treeMid: '#688057',
    treeFront: '#556c47',
    trunk: '#6e5642',
    wallBand: '#cbbba0',
    wallCap: '#b4a387',
    grassBand: '#9eb07d',
    grassTuft: '#899b6a',
    stoneBase: '#c6bca2',
    stoneTile: '#d3cab2',
    stoneShade: '#b0a68c',
  },
  afternoon: {
    skyTop: '#9dc6dc',
    skyMid: '#c2dce4',
    skyBottom: '#dfe5d3',
    groundTop: '#a3b382',
    groundBottom: '#879769',
    celestial: '#fff7d4',
    celestialGlow: 'rgba(255, 247, 212, 0.22)',
    isNight: false,
    cloudMain: '#f4f1e6',
    cloudShade: '#dde1d9',
    farRidge: '#bccdbb',
    roofWall: '#d4c4a8',
    roofWallShade: '#bcac90',
    roofTile: '#b57b63',
    roofTileShade: '#9a644e',
    windowGlow: null,
    treeBack: '#778f65',
    treeMid: '#637c53',
    treeFront: '#506743',
    trunk: '#6a523f',
    wallBand: '#c9b99e',
    wallCap: '#b1a084',
    grassBand: '#99ab79',
    grassTuft: '#849665',
    stoneBase: '#c4ba9f',
    stoneTile: '#d1c8b0',
    stoneShade: '#aea48a',
  },
  evening: {
    skyTop: '#7f6778',
    skyMid: '#bf856c',
    skyBottom: '#deb78d',
    groundTop: '#767a5a',
    groundBottom: '#5e6349',
    celestial: '#ffd89b',
    celestialGlow: 'rgba(255, 198, 130, 0.26)',
    isNight: false,
    cloudMain: '#e5c1a1',
    cloudShade: '#c69a82',
    farRidge: '#9d7c70',
    roofWall: '#a3826f',
    roofWallShade: '#896a5a',
    roofTile: '#7f4f46',
    roofTileShade: '#673d36',
    windowGlow: '#f2c172',
    treeBack: '#5a634b',
    treeMid: '#49533d',
    treeFront: '#3a4431',
    trunk: '#4b3b30',
    wallBand: '#957d6a',
    wallCap: '#7d6655',
    grassBand: '#6f7556',
    grassTuft: '#5b6246',
    stoneBase: '#8f806e',
    stoneTile: '#9d8e7b',
    stoneShade: '#7a6b5b',
  },
  night: {
    skyTop: '#1c233a',
    skyMid: '#27314e',
    skyBottom: '#35405c',
    groundTop: '#2a3638',
    groundBottom: '#202a2d',
    celestial: '#f3e5b2',
    celestialGlow: 'rgba(243, 229, 178, 0.16)',
    isNight: true,
    cloudMain: '#3a4664',
    cloudShade: '#2e3852',
    farRidge: '#2c354f',
    roofWall: '#313950',
    roofWallShade: '#252c40',
    roofTile: '#272c40',
    roofTileShade: '#1d2233',
    windowGlow: '#dfb263',
    treeBack: '#26333e',
    treeMid: '#1f2b35',
    treeFront: '#18222b',
    trunk: '#1f232c',
    wallBand: '#373e52',
    wallCap: '#2c3244',
    grassBand: '#293536',
    grassTuft: '#202b2c',
    stoneBase: '#3c4250',
    stoneTile: '#454c5b',
    stoneShade: '#2f3542',
  },
  rain: {
    skyTop: '#6e8094',
    skyMid: '#8a9aad',
    skyBottom: '#a9b4bd',
    groundTop: '#677865',
    groundBottom: '#566656',
    celestial: '#d6e0ea',
    celestialGlow: 'rgba(214, 224, 234, 0.12)',
    isNight: false,
    cloudMain: '#97a5b3',
    cloudShade: '#7d8c9c',
    farRidge: '#7b8993',
    roofWall: '#8f8c86',
    roofWallShade: '#787671',
    roofTile: '#68676f',
    roofTileShade: '#54535b',
    windowGlow: '#dec07c',
    treeBack: '#55675a',
    treeMid: '#46584b',
    treeFront: '#38483d',
    trunk: '#474642',
    wallBand: '#878782',
    wallCap: '#71726e',
    grassBand: '#647563',
    grassTuft: '#536352',
    stoneBase: '#858c8b',
    stoneTile: '#919897',
    stoneShade: '#717878',
  },
};

interface CourtyardBackdropProps {
  mood: CourtyardMood;
}

export const CourtyardBackdrop: React.FC<CourtyardBackdropProps> = ({ mood }) => {
  const p = COURTYARD_PALETTES[mood];

  return (
    <div
      aria-hidden="true"
      className="absolute inset-0 z-0 pointer-events-none select-none overflow-hidden"
    >
      {/* Upper sky band + lightweight pixel sky SVG */}
      <div
        className="absolute inset-x-0 top-0 h-[56%] transition-colors duration-700 overflow-hidden"
        style={{
          background: `linear-gradient(180deg, ${p.skyTop} 0%, ${p.skyMid} 56%, ${p.skyBottom} 100%)`,
        }}
      >
        <svg
          viewBox="0 0 400 220"
          preserveAspectRatio="xMidYMid slice"
          shapeRendering="crispEdges"
          className="w-full h-full block"
        >
          {p.isNight ? (
            <g>
              <rect x="44" y="34" width="2" height="2" fill={p.celestial} opacity="0.6" />
              <rect x="98" y="64" width="2" height="2" fill={p.celestial} opacity="0.7" />
              <rect x="148" y="36" width="2" height="2" fill={p.celestial} opacity="0.55" />
              <rect x="208" y="28" width="2" height="2" fill={p.celestial} opacity="0.45" />
              <rect x="256" y="48" width="2" height="2" fill={p.celestial} opacity="0.6" />
              <rect x="304" y="34" width="2" height="2" fill={p.celestial} opacity="0.72" />
              <rect x="348" y="62" width="2" height="2" fill={p.celestial} opacity="0.5" />
              {/* Pixel crescent moon visible in upper-left on both phone and desktop */}
              <rect x="108" y="34" width="18" height="18" fill={p.celestialGlow} />
              <rect x="113" y="37" width="8" height="3" fill={p.celestial} />
              <rect x="110" y="40" width="5" height="6" fill={p.celestial} />
              <rect x="113" y="46" width="8" height="3" fill={p.celestial} />
            </g>
          ) : (
            <g opacity={mood === 'rain' ? 0.5 : 0.88}>
              <rect x="102" y="34" width="24" height="24" fill={p.celestialGlow} />
              <rect x="108" y="39" width="12" height="12" fill={p.celestial} />
              <rect x="111" y="36" width="6" height="18" fill={p.celestial} />
              <rect x="105" y="42" width="18" height="6" fill={p.celestial} />
            </g>
          )}

          {/* Soft stepped pixel clouds framed within phone + wide viewport */}
          <g opacity={p.isNight ? 0.5 : 0.86}>
            {/* Left-inner cloud */}
            <rect x="128" y="72" width="38" height="7" fill={p.cloudShade} />
            <rect x="132" y="67" width="30" height="7" fill={p.cloudMain} />
            <rect x="138" y="62" width="16" height="6" fill={p.cloudMain} />

            {/* Right-inner cloud */}
            <rect x="242" y="58" width="42" height="7" fill={p.cloudShade} />
            <rect x="246" y="53" width="34" height="7" fill={p.cloudMain} />
            <rect x="254" y="48" width="18" height="6" fill={p.cloudMain} />

            {/* Outer desktop clouds */}
            <rect x="28" y="88" width="40" height="7" fill={p.cloudShade} />
            <rect x="33" y="83" width="30" height="7" fill={p.cloudMain} />
            <rect x="40" y="78" width="14" height="6" fill={p.cloudMain} />

            <rect x="330" y="84" width="44" height="7" fill={p.cloudShade} />
            <rect x="336" y="79" width="32" height="7" fill={p.cloudMain} />
            <rect x="344" y="74" width="16" height="6" fill={p.cloudMain} />
          </g>
        </svg>
      </div>

      {/* Lower courtyard grass/stone band */}
      <div
        className="absolute inset-x-0 bottom-0 h-[44%] transition-colors duration-700 overflow-hidden"
        style={{
          background: `linear-gradient(180deg, ${p.groundTop} 0%, ${p.groundBottom} 100%)`,
        }}
      >
        <svg
          viewBox="0 0 800 220"
          preserveAspectRatio="xMidYMin slice"
          shapeRendering="crispEdges"
          className="w-full h-full block"
        >
          {/* Courtyard lawn */}
          <rect x="0" y="0" width="800" height="220" fill={p.grassBand} opacity="0.45" />

          {/* Stone courtyard terrace framing the 3D house (visible on 360px phones + wide screens) */}
          <rect x="248" y="8" width="304" height="114" fill={p.stoneBase} />
          <rect x="244" y="8" width="312" height="5" fill={p.stoneShade} />
          <rect x="244" y="118" width="312" height="5" fill={p.stoneShade} />

          {/* Subtle stone courtyard pavers on the flanks */}
          <rect x="260" y="24" width="34" height="14" fill={p.stoneTile} />
          <rect x="268" y="48" width="40" height="16" fill={p.stoneTile} />
          <rect x="256" y="78" width="36" height="14" fill={p.stoneTile} />
          <rect x="506" y="24" width="34" height="14" fill={p.stoneTile} />
          <rect x="492" y="48" width="40" height="16" fill={p.stoneTile} />
          <rect x="508" y="78" width="36" height="14" fill={p.stoneTile} />

          {/* Stepped grass tufts on outer lawn */}
          <g fill={p.grassTuft}>
            <rect x="258" y="144" width="14" height="3" />
            <rect x="262" y="141" width="6" height="3" />
            <rect x="318" y="162" width="16" height="3" />
            <rect x="466" y="158" width="16" height="3" />
            <rect x="518" y="142" width="14" height="3" />
            <rect x="522" y="139" width="6" height="3" />
            <rect x="130" y="46" width="16" height="3" />
            <rect x="184" y="102" width="18" height="3" />
            <rect x="614" y="54" width="16" height="3" />
            <rect x="658" y="106" width="18" height="3" />
          </g>
        </svg>
      </div>

      {/* Horizon skyline strip (rooftops, trees, compound wall) anchored at sky/ground line */}
      <svg
        viewBox="0 0 800 132"
        preserveAspectRatio="xMidYMax slice"
        shapeRendering="crispEdges"
        className="absolute inset-x-0 bottom-[44%] w-full h-[108px] sm:h-[144px] block"
      >
        {/* Distant tree/ridge silhouette */}
        <g opacity="0.72">
          <rect x="0" y="104" width="310" height="22" fill={p.farRidge} />
          <rect x="70" y="94" width="68" height="12" fill={p.farRidge} />
          <rect x="188" y="96" width="54" height="10" fill={p.farRidge} />
          <rect x="490" y="104" width="310" height="22" fill={p.farRidge} />
          <rect x="556" y="96" width="56" height="10" fill={p.farRidge} />
          <rect x="664" y="94" width="72" height="12" fill={p.farRidge} />
        </g>

        {/* Left courtyard neighbors (inner cluster visible on phone + outer cluster for desktop) */}
        <g>
          {/* Far-left neem tree */}
          <rect x="62" y="68" width="40" height="26" fill={p.treeBack} />
          <rect x="70" y="58" width="24" height="12" fill={p.treeBack} />
          <rect x="78" y="94" width="7" height="30" fill={p.trunk} />

          {/* Outer flat-roofed house with rooftop tank */}
          <rect x="112" y="84" width="62" height="40" fill={p.roofWall} />
          <rect x="112" y="84" width="10" height="40" fill={p.roofWallShade} />
          <rect x="110" y="79" width="66" height="5" fill={p.roofTileShade} />
          <rect x="124" y="70" width="12" height="9" fill={p.roofWallShade} />

          {/* Phone-visible left terracotta khaprail rooftop & veranda */}
          <rect x="196" y="94" width="66" height="30" fill={p.roofWall} />
          <rect x="192" y="88" width="74" height="7" fill={p.roofTile} />
          <rect x="200" y="81" width="58" height="7" fill={p.roofTile} />
          <rect x="210" y="76" width="38" height="5" fill={p.roofTileShade} />
          {p.windowGlow ? (
            <>
              <rect x="212" y="102" width="7" height="9" fill={p.windowGlow} />
              <rect x="236" y="102" width="7" height="9" fill={p.windowGlow} />
            </>
          ) : (
            <>
              <rect x="212" y="102" width="7" height="9" fill={p.roofTileShade} opacity="0.55" />
              <rect x="236" y="102" width="7" height="9" fill={p.roofTileShade} opacity="0.55" />
            </>
          )}

          {/* Phone-visible lush mango/neem tree flanking left edge of room */}
          <rect x="256" y="70" width="38" height="24" fill={p.treeMid} />
          <rect x="262" y="60" width="24" height="12" fill={p.treeFront} />
          <rect x="271" y="94" width="7" height="30" fill={p.trunk} />
        </g>

        {/* Right courtyard neighbors (inner palm + rooftop visible on phone + outer cluster for desktop) */}
        <g>
          {/* Phone-visible slender coconut palm flanking right edge of room */}
          <rect x="524" y="54" width="5" height="70" fill={p.trunk} />
          <rect x="506" y="48" width="20" height="5" fill={p.treeBack} />
          <rect x="528" y="47" width="20" height="5" fill={p.treeBack} />
          <rect x="512" y="43" width="14" height="5" fill={p.treeMid} />
          <rect x="526" y="43" width="14" height="5" fill={p.treeMid} />
          <rect x="504" y="53" width="9" height="5" fill={p.treeFront} />
          <rect x="541" y="52" width="9" height="5" fill={p.treeFront} />

          {/* Phone-visible right terracotta-eave courtyard house */}
          <rect x="544" y="92" width="66" height="32" fill={p.roofWall} />
          <rect x="598" y="92" width="12" height="32" fill={p.roofWallShade} />
          <rect x="540" y="85" width="74" height="7" fill={p.roofTile} />
          <rect x="550" y="79" width="54" height="6" fill={p.roofTileShade} />
          {p.windowGlow ? (
            <>
              <rect x="558" y="100" width="7" height="9" fill={p.windowGlow} />
              <rect x="578" y="100" width="7" height="9" fill={p.windowGlow} />
            </>
          ) : (
            <>
              <rect x="558" y="100" width="7" height="9" fill={p.roofTileShade} opacity="0.55" />
              <rect x="578" y="100" width="7" height="9" fill={p.roofTileShade} opacity="0.55" />
            </>
          )}

          {/* Outer courtyard tree & garden wall for desktop */}
          <rect x="634" y="72" width="42" height="24" fill={p.treeMid} />
          <rect x="642" y="62" width="26" height="12" fill={p.treeFront} />
          <rect x="651" y="96" width="7" height="28" fill={p.trunk} />

          <rect x="686" y="90" width="58" height="34" fill={p.roofWallShade} />
          <rect x="682" y="85" width="66" height="5" fill={p.roofTileShade} />
        </g>

        {/* Continuous whitewashed sandstone courtyard boundary wall */}
        <rect x="0" y="122" width="800" height="10" fill={p.wallBand} />
        <rect x="0" y="119" width="800" height="4" fill={p.wallCap} />
      </svg>
    </div>
  );
};
