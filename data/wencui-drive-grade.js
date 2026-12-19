// 文萃樓下車處車道 399908546 的局部抬升（2026-12-19 使用者：「文萃樓的海拔實際上會更高一點」）。
// 模型近似，非測量：從 S06 路口（偏移 0）以一條直坡升到下車處，屋頂下的末段抬到停車場整平高度（knotOffsets 依原路面擬合，使屋頂下路面約 142.5 m），
// 與 data/wencui-terrain.js lotLevel、文萃樓 platformOffset 同步抬高。疊加在共用道路高度場上（local-road-grade.js）。
export const wencuiDriveGrade={"road":399908546,"knotsZ":[-31,-53.4,-61.2],"knotOffsets":[0,0.77,0.53],"smoothing":2,"rampNorth":1,"rampSouth":1,"openEnd":true,"core":6,"fade":14,"reference":"2026-12-19 使用者覺得文萃樓海拔應更高；下車處、停車場與地坪一起抬高 1.0 m（約 141.5→142.5 m），車道坡度約 7%。"};
