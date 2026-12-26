// fileio.js — 读写文件：File System Access API（Chrome / Edge）、zip（JSZip，cdnjs 全局变量）、下载
import { h } from './dom.js';

/** 能不能直接写文件夹：需要 showDirectoryPicker + 安全上下文（https 或 localhost） */
export const fsSupported = () => typeof window.showDirectoryPicker === 'function' && window.isSecureContext !== false;

/** 确认有读写权限（拖进来的文件夹、刷新后的句柄需要重新请求） */
export async function ensurePermission(handle, mode = 'readwrite') {
  if (!handle.queryPermission) return true;
  if ((await handle.queryPermission({ mode })) === 'granted') return true;
  return (await handle.requestPermission({ mode })) === 'granted';
}

/** 文件夹里的文件：Map(小写名 → 实际名)。Windows 文件名不分大小写，所以按小写比较 */
export async function listFiles(dir) {
  const m = new Map();
  for await (const [name, hd] of dir.entries()) if (hd.kind === 'file') m.set(name.toLowerCase(), name);
  return m;
}

export async function readText(dir, name) {
  const fh = await dir.getFileHandle(name);
  return (await fh.getFile()).text();
}

export async function readTextIfExists(dir, name) {
  try {
    return await readText(dir, name);
  } catch (e) {
    if (e.name === 'NotFoundError') return null;
    throw e;
  }
}

/** 写 UTF-8（TextEncoder 不加 BOM），内容原样（生成器已经是 CRLF） */
export async function writeText(dir, name, text) {
  const fh = await dir.getFileHandle(name, { create: true });
  const w = await fh.createWritable();
  try {
    await w.write(new TextEncoder().encode(text));
    await w.close();
  } catch (e) {
    try {
      await w.abort();
    } catch {
      /* ignore */
    }
    throw e;
  }
}

/** 子文件夹存在就返回句柄，不存在返回 null（不创建） */
export async function subdirIfExists(parent, name) {
  try {
    return await parent.getDirectoryHandle(name);
  } catch (e) {
    if (e.name === 'NotFoundError') return null;
    if (e.name === 'TypeMismatchError') throw new Error(`「${name}」已经是一个文件，不是文件夹`);
    throw e;
  }
}

/** 取得或创建子文件夹句柄 */
export async function ensureSubdir(parent, name) {
  try {
    return await parent.getDirectoryHandle(name, { create: true });
  } catch (e) {
    if (e.name === 'TypeMismatchError') throw new Error(`「${name}」已经是一个文件，无法创建同名归档目录`);
    throw e;
  }
}

/** zip：<folder>/<文件>，字符串按 UTF-8（无 BOM）存 */
export async function makeZip(folder, files) {
  if (typeof window.JSZip !== 'function') throw new Error('JSZip 没有加载（需要能访问 cdnjs.cloudflare.com）');
  const zip = new window.JSZip();
  const dir = zip.folder(folder);
  for (const f of files) dir.file(f.name, f.text);
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: filename, style: { display: 'none' } });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}

export function downloadText(name, text) {
  downloadBlob(new Blob([new TextEncoder().encode(text)], { type: 'text/plain' }), name);
}
