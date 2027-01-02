import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractDirectChildren,
  extractSlideLayout,
  hexWithOpacity,
  resolveColorWithOpacity,
} from './pptxLayout';

const SLIDE_CX = 12192000; // 16:9 widescreen (960pt)
const SLIDE_CY = 6858000; // 16:9 widescreen (540pt)

test('extractDirectChildren handles nested identical tags cleanly', () => {
  const xml = `
    <p:grpSp><p:grpSpPr/><p:sp><p:txBody>nested</p:txBody></p:sp><p:grpSp><p:sp>deep</p:sp></p:grpSp></p:grpSp>
    <p:sp><p:txBody>sibling</p:txBody></p:sp>
  `;
  const children = extractDirectChildren(xml, new Set(['p:grpSp', 'p:sp']));
  assert.equal(children.length, 2);
  assert.equal(children[0].tag, 'p:grpSp');
  assert.equal(children[1].tag, 'p:sp');
  assert.ok(children[1].inner.includes('sibling'));
});

test('resolveColorWithOpacity resolves srgb, scheme, and alpha', () => {
  const c1 = resolveColorWithOpacity(
    '<a:srgbClr val="1E3A5F"><a:alpha val="50000"/></a:srgbClr>',
    {}
  );
  assert.equal(c1?.color, '#1E3A5F');
  assert.equal(c1?.opacity, 0.5);
  assert.equal(hexWithOpacity(c1?.color, c1?.opacity), 'rgba(30, 58, 95, 0.500)');

  const c2 = resolveColorWithOpacity('<a:schemeClr val="accent1"/>', {
    accent1: '#D97706',
  });
  assert.equal(c2?.color, '#D97706');
  assert.equal(c2?.opacity, undefined);
});

test('extractSlideLayout preserves coordinates, grouped shapes, styled runs, cropped images, and tables', () => {
  const slideXml = `
    <p:sld>
      <p:cSld>
        <p:spTree>
          <p:pic>
            <p:blipFill><a:blip r:embed="rIdBg"/></p:blipFill>
            <p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${SLIDE_CX}" cy="${SLIDE_CY}"/></a:xfrm></p:spPr>
          </p:pic>
          <p:sp>
            <p:spPr>
              <a:xfrm><a:off x="609600" y="342900"/><a:ext cx="6096000" cy="1371600"/></a:xfrm>
              <a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val 12000"/></a:avLst></a:prstGeom>
              <a:solidFill><a:srgbClr val="0F172A"><a:alpha val="85000"/></a:srgbClr></a:solidFill>
              <a:ln w="25400"><a:solidFill><a:srgbClr val="E3C170"/></a:solidFill></a:ln>
            </p:spPr>
            <p:txBody>
              <a:bodyPr anchor="ctr"/>
              <a:p>
                <a:pPr algn="ctr" lvl="0"><a:buChar char="•"/></a:pPr>
                <a:r>
                  <a:rPr sz="3600" b="1"><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:latin typeface="Arial"/></a:rPr>
                  <a:t>Tình yêu Chúa </a:t>
                </a:r>
                <a:r>
                  <a:rPr sz="2800" i="1"><a:solidFill><a:srgbClr val="FDE047"/></a:solidFill></a:rPr>
                  <a:t>Giăng 3:16</a:t>
                </a:r>
              </a:p>
            </p:txBody>
          </p:sp>
          <p:grpSp>
            <p:grpSpPr>
              <a:xfrm>
                <a:off x="6096000" y="3429000"/><a:ext cx="3048000" cy="1714500"/>
                <a:chOff x="0" y="0"/><a:chExt cx="1000" cy="1000"/>
              </a:xfrm>
            </p:grpSpPr>
            <p:pic>
              <p:blipFill>
                <a:blip r:embed="rIdPhoto"/>
                <a:srcRect l="10000" t="0" r="10000" b="0"/>
              </p:blipFill>
              <p:spPr>
                <a:xfrm><a:off x="500" y="0"/><a:ext cx="500" cy="1000"/></a:xfrm>
              </p:spPr>
            </p:pic>
          </p:grpSp>
          <p:graphicFrame>
            <p:xfrm><a:off x="609600" y="2743200"/><a:ext cx="4876800" cy="1714500"/></p:xfrm>
            <a:graphic>
              <a:graphicData>
                <a:tbl>
                  <a:tblGrid><a:gridCol w="2000"/><a:gridCol w="3000"/></a:tblGrid>
                  <a:tr h="500">
                    <a:tc><a:txBody><a:p><a:r><a:rPr sz="1600" b="1"/><a:t>Cột 1</a:t></a:r></a:p></a:txBody><a:tcPr><a:solidFill><a:srgbClr val="1E293B"/></a:solidFill></a:tcPr></a:tc>
                    <a:tc><a:txBody><a:p><a:r><a:rPr sz="1600"/><a:t>Cột 2</a:t></a:r></a:p></a:txBody><a:tcPr/></a:tc>
                  </a:tr>
                </a:tbl>
              </a:graphicData>
            </a:graphic>
          </p:graphicFrame>
        </p:spTree>
      </p:cSld>
    </p:sld>
  `;

  const layout = extractSlideLayout({
    slideXml,
    slideCx: SLIDE_CX,
    slideCy: SLIDE_CY,
    themeColors: {},
    backgroundMediaId: 'media-bg',
    skipFullBleedRId: 'rIdBg',
    resolveMediaRId: (rId) => (rId === 'rIdPhoto' ? 'media-photo' : undefined),
  });

  assert.ok(layout);
  assert.equal(layout.widthPt, 960);
  assert.equal(layout.heightPt, 540);
  assert.equal(layout.backgroundMediaId, 'media-bg');
  // Background image skipped, leaving shape + grouped pic + table = 3 elements
  assert.equal(layout.elements.length, 3);

  const shape = layout.elements[0];
  assert.equal(shape.kind, 'shape');
  assert.equal(shape.x, 5);
  assert.equal(shape.y, 5);
  assert.equal(shape.w, 50);
  assert.equal(shape.h, 20);
  assert.equal(shape.preset, 'roundRect');
  assert.equal(shape.fillColor, '#0F172A');
  assert.equal(shape.fillOpacity, 0.85);
  assert.equal(shape.strokeColor, '#E3C170');
  assert.equal(shape.strokeWidthPt, 2);
  assert.equal(shape.verticalAlign, 'middle');
  assert.equal(shape.paragraphs?.[0]?.bulletChar, '•');
  assert.equal(shape.paragraphs?.[0]?.runs.length, 2);
  assert.equal(shape.paragraphs?.[0]?.runs[0]?.bold, true);
  assert.equal(shape.paragraphs?.[0]?.runs[0]?.sizePt, 36);
  assert.equal(shape.paragraphs?.[0]?.runs[1]?.color, '#FDE047');
  assert.equal(shape.paragraphs?.[0]?.runs[1]?.italic, true);

  const pic = layout.elements[1];
  assert.equal(pic.kind, 'image');
  assert.equal(pic.mediaId, 'media-photo');
  // Grouped at x=50%, w=25%, child offX=500/1000 => 62.5%
  assert.equal(pic.x, 62.5);
  assert.equal(pic.y, 50);
  assert.equal(pic.w, 12.5);
  assert.equal(pic.h, 25);
  assert.equal(pic.crop?.l, 0.1);
  assert.equal(pic.crop?.r, 0.1);

  const tbl = layout.elements[2];
  assert.equal(tbl.kind, 'table');
  assert.deepEqual(tbl.colWidthsPct, [40, 60]);
  assert.equal(tbl.rows.length, 1);
  assert.equal(tbl.rows[0].cells[0].fillColor, '#1E293B');
  assert.equal(tbl.rows[0].cells[0].paragraphs[0].runs[0].text, 'Cột 1');
});
