import assert from 'node:assert/strict';
import test from 'node:test';
import JSZip from 'jszip';
import {
  buildSermonFromPptx,
  decodeXmlEntities,
  parsePptxBuffer,
  parseSlideXml,
} from './pptxParser.ts';

function makeSlideXml(opts: { title?: string; body?: string[]; footer?: string }): string {
  const parts: string[] = [];
  if (opts.title) {
    parts.push(`
      <p:sp>
        <p:nvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr>
        <p:txBody><a:p><a:r><a:t>${opts.title}</a:t></a:r></a:p></p:txBody>
      </p:sp>
    `);
  }
  if (opts.body && opts.body.length > 0) {
    const paragraphs = opts.body
      .map((line) => `<a:p><a:r><a:t>${line}</a:t></a:r></a:p>`)
      .join('');
    parts.push(`
      <p:sp>
        <p:nvSpPr><p:nvPr/></p:nvPr></p:nvSpPr>
        <p:txBody>${paragraphs}</p:txBody>
      </p:sp>
    `);
  }
  if (opts.footer) {
    parts.push(`
      <p:sp>
        <p:nvSpPr><p:nvPr><p:ph type="ftr"/></p:nvPr></p:nvSpPr>
        <p:txBody><a:p><a:r><a:t>${opts.footer}</a:t></a:r></a:p></p:txBody>
      </p:sp>
    `);
  }
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
  <p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
    <p:cSld><p:spTree>${parts.join('\n')}</p:spTree></p:cSld>
  </p:sld>`;
}

test('decodes XML entities including numeric and hex references', () => {
  assert.equal(
    decodeXmlEntities('A &amp; B &lt;C&gt; &quot;D&quot; &apos;E&apos; &#272;&#x01A1;'),
    'A & B <C> "D" \'E\' Đơ'
  );
});

test('parses slide XML separating title, body, speaker notes, and ignoring footers', () => {
  const slideXml = makeSlideXml({
    title: 'I. Tình Yêu Cứu Chuộc',
    body: [
      'Đọc trọng tâm tại Giăng 3:16-17.',
      'Klei Mphŭn Dơ̆ng 1:1 khẳng định Đức Chúa Trời tạo dựng muôn vật.',
    ],
    footer: 'Hội Thánh Tin Lành — 2026',
  });
  const notesXml = `
    <p:notes>
      <p:sp><p:nvSpPr><p:nvPr><p:ph type="sldNum"/></p:nvPr></p:nvSpPr><p:txBody><a:p><a:r><a:t>2</a:t></a:r></a:p></p:txBody></p:sp>
      <p:sp><p:nvSpPr><p:nvPr><p:ph type="body"/></p:nvPr></p:nvSpPr><p:txBody><a:p><a:r><a:t>Nhắc thêm Ê-phê-sô 2:8-9 khi kết luận.</a:t></a:r></a:p></p:txBody></p:sp>
    </p:notes>
  `;

  const slide = parseSlideXml(slideXml, 2, notesXml);
  assert.equal(slide.index, 2);
  assert.equal(slide.title, 'I. Tình Yêu Cứu Chuộc');
  assert.equal(slide.body.length, 2);
  assert.equal(slide.notes, 'Nhắc thêm Ê-phê-sô 2:8-9 khi kết luận.');
  assert.deepEqual(slide.references, [
    'Giăng 3:16-17',
    'Sáng-thế Ký 1:1',
    'Ê-phê-sô 2:8-9',
  ]);
});

test('reads full .pptx archive in true presentation.xml order with notes and core metadata', async () => {
  const zip = new JSZip();

  zip.file(
    'docProps/core.xml',
    `<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/">
      <dc:title>Sống Trong Ân Điển</dc:title>
      <dc:creator>Mục sư Nguyễn Văn An</dc:creator>
    </cp:coreProperties>`
  );

  // Order puts slide2 BEFORE slide1 to verify presentation.xml ordering is respected
  zip.file(
    'ppt/presentation.xml',
    `<p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
      <p:sldIdLst>
        <p:sldId id="256" r:id="rId2"/>
        <p:sldId id="257" r:id="rId1"/>
      </p:sldIdLst>
    </p:presentation>`
  );
  zip.file(
    'ppt/_rels/presentation.xml.rels',
    `<Relationships>
      <Relationship Id="rId1" Target="slides/slide2.xml"/>
      <Relationship Id="rId2" Target="slides/slide1.xml"/>
    </Relationships>`
  );

  zip.file(
    'ppt/slides/slide1.xml',
    makeSlideXml({
      title: 'Ân Điển Đủ Cho Mọi Ngày',
      body: ['Câu gốc: Thi-thiên 23:1-6'],
    })
  );
  zip.file(
    'ppt/slides/slide2.xml',
    makeSlideXml({
      title: 'Kết Luận &amp; Cầu Nguyện',
      body: ['Hãy vững lòng trong Rô-ma 8:28 và Y-Yôhan 3:16.'],
    })
  );
  zip.file(
    'ppt/slides/_rels/slide2.xml.rels',
    `<Relationships>
      <Relationship Id="rId1" Target="../notesSlides/notesSlide2.xml"/>
    </Relationships>`
  );
  zip.file(
    'ppt/notesSlides/notesSlide2.xml',
    `<p:notes><p:sp><p:nvSpPr><p:nvPr><p:ph type="body"/></p:nvPr></p:nvSpPr><p:txBody><a:p><a:r><a:t>Kêu gọi hội chúng đọc I Cô-rinh-tô 13:4-8.</a:t></a:r></a:p></p:txBody></p:sp></p:notes>`
  );

  const buffer = await zip.generateAsync({ type: 'uint8array' });
  const deck = await parsePptxBuffer(buffer, 'an-dien-chua-nhat.pptx');

  assert.equal(deck.title, 'Ân Điển Đủ Cho Mọi Ngày');
  assert.equal(deck.speaker, 'Mục sư Nguyễn Văn An');
  assert.equal(deck.slides.length, 2);
  assert.equal(deck.slides[0].title, 'Ân Điển Đủ Cho Mọi Ngày');
  assert.equal(deck.slides[1].title, 'Kết Luận & Cầu Nguyện');
  assert.deepEqual(deck.uniqueReferences, [
    'Thi-thiên 23:1-6',
    'Rô-ma 8:28',
    'Giăng 3:16',
    'I Cô-rinh-tô 13:4-8',
  ]);

  const sermon = buildSermonFromPptx(deck);
  assert.equal(sermon.mainReference, 'Thi-thiên 23:1-6');
  assert.equal(sermon.slides?.length, 2);
  assert.equal(sermon.sourceFileName, 'an-dien-chua-nhat.pptx');
});

test('rejects legacy .ppt and invalid files with clear Vietnamese errors', async () => {
  await assert.rejects(
    () => parsePptxBuffer(new Uint8Array([1, 2, 3]), 'bai-giang.ppt'),
    /\.pptx/
  );
  await assert.rejects(
    () => parsePptxBuffer(new Uint8Array([1, 2, 3]), 'not-a-deck.pdf'),
    /\.pptx/
  );
  await assert.rejects(
    () => parsePptxBuffer(new Uint8Array([1, 2, 3]), 'broken.pptx'),
    /Không thể đọc/
  );
});

test('extracts slide backgrounds across slide, master inheritance, gradient, solid theme colors, and full-bleed pic while rejecting SVG', async () => {
  const zip = new JSZip();
  // Minimal 1x1 valid PNG bytes
  const fakePng = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13]);
  const fakeJpg = new Uint8Array([255, 216, 255, 224, 0, 16, 74, 70, 73, 70]);

  zip.file('ppt/theme/theme1.xml', `
    <a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
      <a:themeElements>
        <a:clrScheme name="Custom">
          <a:dk1><a:srgbClr val="112233"/></a:dk1>
          <a:lt1><a:srgbClr val="FAF6EF"/></a:lt1>
          <a:accent1><a:srgbClr val="B45309"/></a:accent1>
        </a:clrScheme>
      </a:themeElements>
    </a:theme>
  `);

  zip.file('ppt/presentation.xml', `
    <p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
      <p:sldSz cx="12192000" cy="6858000"/>
      <p:sldIdLst>
        <p:sldId id="1" r:id="rId1"/>
        <p:sldId id="2" r:id="rId2"/>
        <p:sldId id="3" r:id="rId3"/>
        <p:sldId id="4" r:id="rId4"/>
        <p:sldId id="5" r:id="rId5"/>
      </p:sldIdLst>
    </p:presentation>
  `);
  zip.file('ppt/_rels/presentation.xml.rels', `
    <Relationships>
      <Relationship Id="rId1" Target="slides/slide1.xml"/>
      <Relationship Id="rId2" Target="slides/slide2.xml"/>
      <Relationship Id="rId3" Target="slides/slide3.xml"/>
      <Relationship Id="rId4" Target="slides/slide4.xml"/>
      <Relationship Id="rId5" Target="slides/slide5.xml"/>
    </Relationships>
  `);

  zip.file('ppt/media/master-bg.png', fakePng);
  zip.file('ppt/media/full-pic.jpg', fakeJpg);
  zip.file('ppt/media/bad.svg', '<svg xmlns="http://www.w3.org/2000/svg"></svg>');

  // Master defines shared image background
  zip.file('ppt/slideMasters/slideMaster1.xml', `
    <p:sldMaster xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
      <p:cSld><p:bg><p:bgPr><a:blipFill><a:blip r:embed="rIdBg"/></a:blipFill></p:bgPr></p:bg></p:cSld>
    </p:sldMaster>
  `);
  zip.file('ppt/slideMasters/_rels/slideMaster1.xml.rels', `
    <Relationships><Relationship Id="rIdBg" Target="../media/master-bg.png"/></Relationships>
  `);

  zip.file('ppt/slideLayouts/slideLayout1.xml', `<p:sldLayout xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld/></p:sldLayout>`);
  zip.file('ppt/slideLayouts/_rels/slideLayout1.xml.rels', `
    <Relationships><Relationship Id="rIdM" Target="../slideMasters/slideMaster1.xml"/></Relationships>
  `);

  // Slide 1: inherits master image + explicit text formatting (font, size, color, align)
  zip.file('ppt/slides/slide1.xml', `
    <p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
      <p:cSld><p:spTree>
        <p:sp>
          <p:nvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr>
          <p:txBody><a:p><a:pPr algn="ctr"/><a:r><a:rPr sz="4800"><a:solidFill><a:srgbClr val="FDE047"/></a:solidFill><a:latin typeface="Merriweather"/></a:rPr><a:t>Chúa Là Đấng Chăn Giữ</a:t></a:r></a:p></p:txBody>
        </p:sp>
        <p:sp>
          <p:nvSpPr><p:nvPr/></p:nvSpPr>
          <p:txBody><a:p><a:r><a:rPr sz="2400"><a:solidFill><a:schemeClr val="lt1"/></a:solidFill></a:rPr><a:t>Thi-thiên 23:1</a:t></a:r></a:p></p:txBody>
        </p:sp>
      </p:spTree></p:cSld>
    </p:sld>
  `);
  zip.file('ppt/slides/_rels/slide1.xml.rels', `
    <Relationships><Relationship Id="rIdL" Target="../slideLayouts/slideLayout1.xml"/></Relationships>
  `);

  // Slide 2: explicit gradient background using theme accent color
  zip.file('ppt/slides/slide2.xml', `
    <p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
      <p:cSld>
        <p:bg><p:bgPr><a:gradFill><a:gsLst>
          <a:gs pos="0"><a:schemeClr val="dk1"/></a:gs>
          <a:gs pos="100000"><a:schemeClr val="accent1"/></a:gs>
        </a:gsLst><a:lin ang="2700000"/></a:gradFill></p:bgPr></p:bg>
        <p:spTree><p:sp><p:nvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:txBody><a:p><a:r><a:t>Trang Gradient</a:t></a:r></a:p></p:txBody></p:sp></p:spTree>
      </p:cSld>
    </p:sld>
  `);

  // Slide 3: solid background via theme schemeClr
  zip.file('ppt/slides/slide3.xml', `
    <p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
      <p:cSld>
        <p:bg><p:bgPr><a:solidFill><a:schemeClr val="accent1"/></a:solidFill></p:bgPr></p:bg>
        <p:spTree><p:sp><p:nvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:txBody><a:p><a:r><a:t>Trang Màu Đặc</a:t></a:r></a:p></p:txBody></p:sp></p:spTree>
      </p:cSld>
    </p:sld>
  `);

  // Slide 4: full-bleed <p:pic> background (covers 100% of slide area)
  zip.file('ppt/slides/slide4.xml', `
    <p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
      <p:cSld><p:spTree>
        <p:pic>
          <p:blipFill><a:blip r:embed="rIdPic"/></p:blipFill>
          <p:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="12192000" cy="6858000"/></a:xfrm></p:spPr>
        </p:pic>
        <p:sp><p:nvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:txBody><a:p><a:r><a:t>Trang Ảnh Toàn Màn</a:t></a:r></a:p></p:txBody></p:sp>
      </p:spTree></p:cSld>
    </p:sld>
  `);
  zip.file('ppt/slides/_rels/slide4.xml.rels', `
    <Relationships><Relationship Id="rIdPic" Target="../media/full-pic.jpg"/></Relationships>
  `);

  // Slide 5: SVG background MUST be rejected for safety
  zip.file('ppt/slides/slide5.xml', `
    <p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
      <p:cSld>
        <p:bg><p:bgPr><a:blipFill><a:blip r:embed="rIdSvg"/></a:blipFill></p:bgPr></p:bg>
        <p:spTree><p:sp><p:nvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr><p:txBody><a:p><a:r><a:t>Trang SVG Bị Chặn</a:t></a:r></a:p></p:txBody></p:sp></p:spTree>
      </p:cSld>
    </p:sld>
  `);
  zip.file('ppt/slides/_rels/slide5.xml.rels', `
    <Relationships><Relationship Id="rIdSvg" Target="../media/bad.svg"/></Relationships>
  `);

  const buffer = await zip.generateAsync({ type: 'uint8array' });
  const deck = await parsePptxBuffer(buffer, 'styled-deck.pptx');

  // Only 2 safe raster images extracted (master PNG + full-bleed JPG); SVG rejected
  assert.equal(deck.mediaAssets.length, 2);
  assert.ok(deck.mediaAssets.every((a) => a.mime !== 'image/svg+xml'));

  // Slide 1 inherited master PNG + text styles
  assert.ok(deck.slides[0].style?.backgroundMediaId);
  assert.equal(deck.slides[0].style?.fontFamily, 'merriweather');
  assert.equal(deck.slides[0].style?.titleColor, '#FDE047');
  assert.equal(deck.slides[0].style?.bodyColor, '#FAF6EF');
  assert.equal(deck.slides[0].style?.textAlign, 'center');
  assert.equal(deck.slides[0].style?.titleSizePx, 55);
  assert.equal(deck.slides[0].style?.bodySizePx, 26);

  // Slide 2 gradient with resolved theme colors
  assert.equal(
    deck.slides[1].style?.backgroundGradient,
    'linear-gradient(135deg, #112233 0%, #B45309 100%)'
  );

  // Slide 3 solid fill from theme accent1
  assert.equal(deck.slides[2].style?.backgroundColor, '#B45309');

  // Slide 4 full-bleed <p:pic> extracted as backgroundMediaId
  assert.ok(deck.slides[3].style?.backgroundMediaId);
  assert.notEqual(
    deck.slides[3].style?.backgroundMediaId,
    deck.slides[0].style?.backgroundMediaId
  );

  // Slide 5 SVG rejected, no backgroundMediaId attached
  assert.equal(deck.slides[4].style?.backgroundMediaId, undefined);
});

test('does not let bgRef block full-bleed shapes or master images, supports case-insensitive paths, gallery images, and rich text styles', async () => {
  const zip = new JSZip();
  // Build valid-header PNG (> 1.5KB) so gallery scanning also keeps it
  const bigPng = new Uint8Array(1600);
  bigPng.set([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13], 0);
  const bigJpg = new Uint8Array(1600);
  bigJpg.set([255, 216, 255, 224, 0, 16, 74, 70, 73, 70], 0);
  const extraPng = new Uint8Array(1600);
  extraPng.set([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13], 0);
  extraPng[20] = 77;

  zip.file('ppt/media/masterbg.png', bigPng);
  // Extensionless file sniffed by magic bytes as JPEG
  zip.file('ppt/media/shape_wall', bigJpg);
  // Unreferenced gallery image inside ppt/media/
  zip.file('ppt/media/gallery_extra.png', extraPng);

  zip.file('ppt/presentation.xml', `
    <p:presentation xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
      <p:sldSz cx="12192000" cy="6858000"/>
      <p:sldIdLst>
        <p:sldId id="1" r:id="rId1"/>
        <p:sldId id="2" r:id="rId2"/>
      </p:sldIdLst>
    </p:presentation>
  `);
  zip.file('ppt/_rels/presentation.xml.rels', `
    <Relationships>
      <Relationship Id="rId1" Target="slides/slide1.xml"/>
      <Relationship Id="rId2" Target="slides/slide2.xml"/>
    </Relationships>
  `);

  zip.file('ppt/slideMasters/slideMaster1.xml', `
    <p:sldMaster xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
      <p:cSld><p:bg><p:bgPr><a:blipFill><a:blip r:embed="rIdBg"/></a:blipFill></p:bgPr></p:bg></p:cSld>
    </p:sldMaster>
  `);
  // Uppercase path to test case-insensitive ZIP lookup
  zip.file('ppt/slideMasters/_rels/slideMaster1.xml.rels', `
    <Relationships><Relationship Id="rIdBg" Target="../MEDIA/MasterBg.PNG"/></Relationships>
  `);
  zip.file('ppt/slideLayouts/slideLayout1.xml', `<p:sldLayout xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld/></p:sldLayout>`);
  zip.file('ppt/slideLayouts/_rels/slideLayout1.xml.rels', `
    <Relationships><Relationship Id="rIdM" Target="../slideMasters/slideMaster1.xml"/></Relationships>
  `);

  // Slide 1: has generic <p:bgRef> AND rich formatted text — MUST still inherit master PNG!
  zip.file('ppt/slides/slide1.xml', `
    <p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
      <p:cSld>
        <p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg>
        <p:spTree>
          <p:sp>
            <p:nvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr>
            <p:txBody><a:p><a:pPr algn="just"><a:lnSpc><a:spcPct val="140000"/></a:lnSpc></a:pPr><a:r><a:rPr b="1" i="1" u="sng" sz="4400"/><a:t>Tiêu Đề Giáng Sinh</a:t></a:r></a:p></p:txBody>
          </p:sp>
          <p:sp>
            <p:nvSpPr><p:nvPr/></p:nvSpPr>
            <p:txBody><a:p><a:r><a:rPr b="1" i="1" u="sng" sz="2200"/><a:t>Mar-kôs 5:36 ; Yô-han 1:46b</a:t></a:r></a:p></p:txBody>
          </p:sp>
        </p:spTree>
      </p:cSld>
    </p:sld>
  `);
  zip.file('ppt/slides/_rels/slide1.xml.rels', `
    <Relationships><Relationship Id="rIdL" Target="../slideLayouts/slideLayout1.xml"/></Relationships>
  `);

  // Slide 2: <p:sp> rectangle covering 60% of slide area with <a:blipFill> + bgRef
  zip.file('ppt/slides/slide2.xml', `
    <p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
      <p:cSld>
        <p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg>
        <p:spTree>
          <p:sp>
            <p:spPr>
              <a:xfrm><a:off x="0" y="0"/><a:ext cx="12192000" cy="4114800"/></a:xfrm>
              <a:blipFill><a:blip r:embed="rIdWall"/></a:blipFill>
            </p:spPr>
          </p:sp>
          <p:sp>
            <p:nvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr>
            <p:txBody><a:p><a:r><a:t>Trang Nền Shape</a:t></a:r></a:p></p:txBody>
          </p:sp>
        </p:spTree>
      </p:cSld>
    </p:sld>
  `);
  zip.file('ppt/slides/_rels/slide2.xml.rels', `
    <Relationships>
      <Relationship Id="rIdL" Target="../slideLayouts/slideLayout1.xml"/>
      <Relationship Id="rIdWall" Target="../media/SHAPE_WALL"/>
    </Relationships>
  `);

  const buffer = await zip.generateAsync({ type: 'uint8array' });
  const deck = await parsePptxBuffer(buffer, 'christmas.pptx');

  // Slide 1 inherited master PNG despite <p:bgRef>
  assert.ok(deck.slides[0].style?.backgroundMediaId, 'bgRef must not block master background image');
  assert.equal(deck.slides[0].style?.textAlign, 'justify');
  assert.equal(deck.slides[0].style?.lineHeight, 1.4);
  assert.equal(deck.slides[0].style?.titleBold, true);
  assert.equal(deck.slides[0].style?.titleItalic, true);
  assert.equal(deck.slides[0].style?.titleUnderline, true);
  assert.equal(deck.slides[0].style?.bodyBold, true);
  assert.equal(deck.slides[0].style?.bodyItalic, true);
  assert.equal(deck.slides[0].style?.bodyUnderline, true);

  // References parsed from Turn 5 slide
  assert.deepEqual(deck.slides[0].references, ['Mác 5:36', 'Giăng 1:46']);

  // Slide 2 detected <p:sp><a:blipFill> covering 60% of slide + sniffed JPEG
  assert.ok(deck.slides[1].style?.backgroundMediaId, 'p:sp with blipFill must be detected');
  assert.notEqual(deck.slides[1].style?.backgroundMediaId, deck.slides[0].style?.backgroundMediaId);
  const slide2Asset = deck.mediaAssets.find((a) => a.id === deck.slides[1].style?.backgroundMediaId);
  assert.equal(slide2Asset?.mime, 'image/jpeg');

  // All 3 raster assets (master PNG, sniffed JPEG, gallery extra PNG) exposed in deck & sermon.mediaRefs
  assert.equal(deck.mediaAssets.length, 3);
  const sermon = buildSermonFromPptx(deck);
  assert.equal(sermon.mediaRefs?.length, 3);
});

