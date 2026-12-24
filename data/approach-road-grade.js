// S26 / S28 / S32 與 S27（高斯、寰宇南側）的均勻縱坡（2026-12-23，隨道路北移一起調整）。模型近似，非實測。
// chains：依序相接的路段；中心線在 start（離第一點 m）與 end（負值為離終點 m）之間拉成單一均勻縱坡，via 之後的路段共用路口高度。
// 兩端是 S05 的路面與人行道（橫向保持水平的範圍），不更動。
export const approachRoadGrade={chains:[{roads:[418049573,418049575],start:10,end:-14},{roads:[418049574],start:'junction',end:-10}],smoothing:3,core:6,fade:15,mainRoad:{road:218881800,clear:9,full:13},
 reference:'使用者2026-12-23同意道路依空拍圖北移；接S05一段原為26～29%陡坡，拉成均勻坡。'};
