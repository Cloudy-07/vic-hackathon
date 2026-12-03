import fs from 'node:fs';
import path from 'node:path';
import { buildUnimentorPdfBuffer, formatFileSizeKb } from '../utils/pdf';

const ROOT_DIR = path.resolve(__dirname, '../../..');
const OUT_DIR = path.join(ROOT_DIR, 'docs');

const DOCS_TO_EXPORT = [
  {
    src: 'TONG_HOP_SYNAPSEONE_UNIMENTOR.md',
    out: 'Unimentor_Tong_Hop_SynapseOne.pdf',
    title: 'Tổng hợp Kiến thức & Dịch vụ SynapseOne trong Unimentor',
    subtitle: 'Kiến trúc 2 tầng, giải mã 10 dịch vụ SynapseOne, luồng liên dịch vụ và bộ câu hỏi vấn đáp Hackathon',
    category: 'Tài liệu Kiến trúc & Học thuật SynapseOne',
    tags: ['SynapseOne', 'Tier-1 PaaS', 'AI Twin', 'SOS 20 phút', 'Property Graph'],
  },
  {
    src: 'GIAI_THICH_HE_THONG.md',
    out: 'Unimentor_Giai_Thich_He_Thong.pdf',
    title: 'Cẩm nang Kiến trúc & Giải thích Toàn bộ Hệ thống Unimentor',
    subtitle: 'Giải phẫu Backend Express/TypeScript, Frontend React 19, 5 luồng nghiệp vụ A–E và bộ kiểm thử 27 test',
    category: 'Tài liệu Đặc tả Hệ thống',
    tags: ['Unimentor MVP', 'Fullstack TypeScript', 'SynapseOne SDK', 'Testing'],
  },
  {
    src: 'README.md',
    out: 'Unimentor_Huong_Dan_Trien_Khai.pdf',
    title: 'Hướng dẫn Triển khai & Vận hành Unimentor',
    subtitle: 'Bảng ánh xạ dịch vụ SynapseOne, cấu hình .env, tài khoản mẫu và quy trình kiểm thử tự động',
    category: 'Tài liệu Hướng dẫn Vận hành',
    tags: ['Quickstart', 'SynapseOne', 'Demo Guide'],
  },
];

async function run() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  for (const item of DOCS_TO_EXPORT) {
    const srcPath = path.join(ROOT_DIR, item.src);
    if (!fs.existsSync(srcPath)) continue;
    const body = fs.readFileSync(srcPath, 'utf8');
    const pdfBuffer = await buildUnimentorPdfBuffer({
      title: item.title,
      subtitle: item.subtitle,
      author: 'Đội ngũ Phát triển Unimentor (VIC Hackathon)',
      category: item.category,
      tags: item.tags,
      body,
    });
    const outPath = path.join(OUT_DIR, item.out);
    fs.writeFileSync(outPath, pdfBuffer);
    console.log(`✅ Đã xuất PDF: docs/${item.out} (${formatFileSizeKb(pdfBuffer.length)})`);
  }
}

run().catch((err) => {
  console.error('❌ Lỗi xuất tài liệu PDF:', err);
  process.exit(1);
});
