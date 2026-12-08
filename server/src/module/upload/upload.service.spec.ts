import fs from 'fs';
import os from 'os';
import path from 'path';
import { UploadService } from './upload.service';

describe('UploadService.thunkStreamMerge', () => {
  let dir: string;
  let service: UploadService;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'thunk-merge-'));
    const config = { get: () => undefined } as any;
    service = new UploadService({} as any, config);
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('merges the chunks in order and removes the chunk directory', async () => {
    const chunks = path.join(dir, 'chunks');
    fs.mkdirSync(chunks);
    fs.writeFileSync(path.join(chunks, 'f@1'), 'b');
    fs.writeFileSync(path.join(chunks, 'f@0'), 'a');
    const target = path.join(dir, 'out.txt');

    await service.thunkStreamMerge(chunks, target);

    expect(fs.readFileSync(target, 'utf8')).toBe('ab');
    expect(fs.existsSync(chunks)).toBe(false);
  });

  it('rejects instead of crashing when a chunk cannot be read', async () => {
    const chunks = path.join(dir, 'chunks');
    fs.mkdirSync(chunks);
    fs.writeFileSync(path.join(chunks, 'f@0'), 'a');
    // f@1 disappears between the directory listing and the read
    fs.writeFileSync(path.join(chunks, 'f@1'), 'b');
    const origCreate = fs.createReadStream;
    const spy = jest.spyOn(fs, 'createReadStream').mockImplementation(((p: any, o: any) => {
      if (String(p).endsWith('f@1')) fs.unlinkSync(p);
      return origCreate(p, o);
    }) as any);
    const target = path.join(dir, 'out.txt');

    await expect(service.thunkStreamMerge(chunks, target)).rejects.toThrow(/ENOENT/);
    // the failed merge keeps the chunks so the client can retry
    expect(fs.existsSync(chunks)).toBe(true);
    spy.mockRestore();
  });
});
