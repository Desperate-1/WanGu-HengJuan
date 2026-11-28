// 圆盘几何：轨道层 inset:0 撑满 .wg-orb（边长 = 盘径），标签挂在臂的正上端（半径 50% 处）再
// rotate(θ) 公转，于是标签中心相对盘心的位移就是 (r·cosθ, r·sinθ)。
// 半径取实测值而不是把 CSS 的 85vh 再抄一遍：窄屏媒体查询会把 --orb-size 改成 min(60vw, 26vh)，
// 抄数字的那一处一定会和画面漂移。
// 角度约定同 Astrolabe：3 点钟 = 0°、顺时针为正（屏幕 y 轴向下，故正角度落在 6 点钟一侧）。
// 「渲染」「落定选中」「取景校验」三方共用这一份公式。
export const ORBIT_R = 0.5; // 标签停在轨道半径的 50% 边长处（.alb-dot{top:0;left:50%} 挂在 inset:0 的臂上）

export function orbGeometry(): { cx: number; cy: number; r: number } {
  const el = document.querySelector('.wg-orb');
  if (!el) return { cx: 0, cy: 0, r: 0 };
  const b = el.getBoundingClientRect();
  return { cx: b.left + b.width / 2, cy: b.top + b.height / 2, r: b.width * ORBIT_R };
}
