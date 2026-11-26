/* ==========================================================================
   UI Component: Static SVG Icon Builder
   ========================================================================== */

/**
 * Builds an inline SVG icon element from static path data.
 * @param {string[]} pathData
 * @param {string} [viewBox='0 0 24 24']
 * @param {number} [size=18]
 * @returns {SVGSVGElement}
 */
export function createSvgIcon(pathData, viewBox = '0 0 24 24', size = 18) {
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  pathData.forEach((d) => {
    const path = document.createElementNS(svgNS, 'path');
    path.setAttribute('d', d);
    svg.appendChild(path);
  });
  return svg;
}
