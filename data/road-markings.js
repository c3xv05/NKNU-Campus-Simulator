// Orthophoto-verified road markings for Yanchao campus (NLSC 2023 PHOTO2 z20).
// Main-gate roundabout (route.entrance / entranceApron) is intentionally omitted.
export const roadMarkings = {
  source: 'NLSC 2023 PHOTO2 orthophoto (z20)',
  crosswalks: [
    // S05 Zhili NE corner (just south of S05/S06/環手星月大道 junction)
    { id: 's05-zhili-ne', osm: 218881800, distance: 23.4, kind: 'zebra', width: 3.0, stopDirs: [-1, 1], curbRamps: true },
    // 環手星月大道 NE of S05/S06 junction
    { id: 'xingyue-s05-ne', osm: 293423735, distance: 163.5, kind: 'band', width: 2.6, stopDirs: [1], slowDirs: [1], curbRamps: true },
    // 環手星月大道 W of 燕窩/清心路 junction
    { id: 'xingyue-yanwo-w', osm: 293423735, distance: 14.9, kind: 'zebra', width: 3.0, stopDirs: [-1], curbRamps: true },
    // 清心路 S of 燕窩 junction
    { id: 'qingxin-yanwo-s', osm: 218881793, distance: 262.8, kind: 'band', width: 2.4, stopDirs: [1], curbRamps: true },
    // 清心路 outside 操場司令台
    { id: 'qingxin-track', osm: 218881793, distance: 135.3, kind: 'band', width: 2.4, stopDirs: [], curbRamps: true },
    // 清心路 N of 體育館/環手星月大道 junction
    { id: 'qingxin-gym-n', osm: 218881793, distance: 14.4, kind: 'band', width: 2.6, stopDirs: [-1], slowDirs: [-1], arrows: [{ dir: -1, offset: 6.5, kind: 'straightLeft' }], curbRamps: true },
    // 環手星月大道 SW of 體育館/清心路 junction (yellow rumble/crossing band)
    { id: 'xingyue-gym-sw', osm: 399830914, distance: 8.5, kind: 'yellowBand', width: 2.4, stopDirs: [-1], curbRamps: true },
    // 師大路三段 outside 圖資大樓 fan plaza (S leg of Y-junction)
    { id: 's03-library-fan', osm: 293423728, distance: 6.5, kind: 'band', width: 2.6, stopDirs: [-1], slowDirs: [-1], curbRamps: true },
    // 環手星月大道 NE leg of 圖資大樓 Y-junction
    { id: 'xingyue-library-ne', osm: 399830914, distance: 45.0, kind: 'zebra', width: 3.0, stopDirs: [1], curbRamps: true },
    // 師大路四段 NW leg of 圖資大樓 Y-junction (just south of 418049574 mouth)
    { id: 's05-library-nw', osm: 218881800, distance: 206.0, kind: 'zebra', width: 3.0, stopDirs: [1], curbRamps: true },
    // 師大路二段 W leg of S03/S04/莘學路 junction
    { id: 's02-jct-w', osm: 399030881, distance: 16.6, kind: 'zebra', width: 3.0, stopDirs: [-1], curbRamps: true },
    // 莘學路 S leg of S03/S04/莘學路 junction
    { id: 'xinxue-jct-s', osm: 218881794, distance: 126.8, kind: 'zebra', width: 3.0, stopDirs: [1], curbRamps: true },
    // 師大路三段 N leg of S03/S04/莘學路 junction
    { id: 's03-jct-n', osm: 293423728, distance: 148.8, kind: 'band', width: 2.6, stopDirs: [1], slowDirs: [1], curbRamps: true },
  ],
  stopLines: [
    // 向陽路 approaching 環手星月大道
    { id: 'xiangyang-xingyue', osm: 218881795, distance: 219.0, dir: 1 },
  ],
  yellowGrids: [
    // Yellow hatched no-stopping grid on 詠霽路 outside 歸燕食巢 entrance.
    // 2026-12-04 user: in front of the main door, in the canteen-side lane (was distance 311.5, centred, 5.2 m wide).
    { id: 'yongji-swallow', osm: 293423729, distance: 316.6, offset: -2.55, length: 7.0, width: 4.5 },
  ],
  // Curved white dashed guide lines inside 圖資大樓 Y-junction (NLSC 2023 PHOTO2)
  guideCurves: [
    {
      id: 'library-y-s-ne',
      points: [[-22.2, -83.5], [-21.0, -90.5], [-16.8, -97.0], [-10.0, -101.8], [-3.0, -105.0]],
    },
  ],
};
