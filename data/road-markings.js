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
    // 環手星月大道 S11 SW of S10/S11 junction (yellow rumble/crossing band, NLSC 2023 PHOTO2)
    { id: 'xingyue-gym-sw', osm: 218881799, distance: 17.5, kind: 'yellowBand', width: 2.4, stopDirs: [], curbRamps: false, span: [-3.5, 10.6] }, // span: band reaches the widened south kerb (54.5, -135.2) on the orthophoto
    // 清心路 S10 approaching S10/S11 junction (crosswalk band + stop line + turn arrow, NLSC 2023 PHOTO2)
    { id: 's10-qingxin-band', osm: 293423731, distance: 9.0, kind: 'band', width: 2.4, stopDirs: [1], arrows: [{ dir: 1, offset: 4.5, kind: 'straightLeft' }], curbRamps: false },
    // 師大路三段 outside 圖資大樓 fan plaza (S leg of Y-junction)
    { id: 's03-library-fan', osm: 293423728, distance: 6.5, kind: 'band', width: 2.6, stopDirs: [-1], slowDirs: [-1], curbRamps: true, span: [-10.55, 5.25] }, // span: band continues across the east roadside bay to the orthophoto kerb (facilities/library-junction)
    // 環手星月大道 NE leg of 圖資大樓 Y-junction
    { id: 'xingyue-library-ne', osm: 399830914, distance: 39.6, kind: 'zebra', width: 3.0, stopDirs: [1], curbRamps: true },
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
    // 東側聯絡道 approaching S10/S11 junction
    { id: 'east-service-s11', osm: 218881797, distance: 6.5, dir: -1 },
    // 環手星月大道 entering the 圖資大樓 Y-junction at the island mouth (NLSC 2023 PHOTO2; facilities/library-junction)
    { id: 'xingyue-library-mouth', osm: 399830914, distance: 58.1, dir: 1 },
  ],
  yellowGrids: [
    // Yellow hatched no-stopping grid on 詠霽路 outside 歸燕食巢 entrance.
    // 2026-12-04 user: in front of the main door, in the canteen-side lane (was distance 311.5, centred, 5.2 m wide).
    { id: 'yongji-swallow', osm: 293423729, distance: 316.6, offset: -2.55, length: 7.0, width: 4.5 },
  ],
  // S27 高斯南側機車格 (NLSC 2023 PHOTO2): one row of cross stalls down the middle, a lane on each side (southbound on the
  // west, northbound on the east) and a double dashed give-way line at the north mouth. South end partly under trees.
  scooterRows: [
    { id: 's27-gauss-scooters', osm: 418049574, from: 8.0, to: 44.0, width: 2.1, pitch: 1.12, giveWay: 5.6, arrows: [11.5, 40.5] },
  ],
  // Curved white dashed guide lines inside 圖資大樓 Y-junction (NLSC 2023 PHOTO2)
  guideCurves: [
    // Re-traced 2026-12-04 with the enlarged junction (facilities/library-junction): S04 → S13 (NE), S04 → S05 (NW)
    // and the curved dashed give-way line across the island mouth.
    {
      id: 'library-y-s-ne',
      points: [[-20.5, -84.0], [-18.0, -89.0], [-15.3, -92.5], [-12.0, -95.3], [-8.7, -97.5]],
    },
    {
      id: 'library-y-s-nw',
      points: [[-24.1, -81.0], [-26.6, -86.0], [-28.5, -89.8], [-32.4, -95.3], [-34.5, -98.0]],
    },
    {
      id: 'library-y-mouth',
      points: [[-32.4, -95.0], [-28.5, -93.6], [-23.0, -92.8], [-19.1, -93.4], [-15.3, -94.5], [-10.9, -96.1]],
    },
  ],
};
