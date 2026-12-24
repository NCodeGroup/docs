// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { after, describe, it } from 'node:test';
import { root } from './helpers.mjs';

// scripts/Use-Toolchain.ps1 is the Landing prelude: it puts the user-profile .NET SDK first on PATH when the dotnet
// already there fails, and leaves a dotnet that works alone. Each case runs it in a new pwsh with a made-up home and
// PATH, whose dotnet commands are shell scripts, so it runs where a shell script does and pwsh is on PATH.
const pwsh = (process.env.PATH ?? '')
  .split(delimiter)
  .map((folder) => join(folder, 'pwsh'))
  .find((file) => existsSync(file));
const skip = process.platform === 'win32' || !pwsh ? 'needs pwsh and a POSIX shell' : false;

describe('the toolchain prelude', { skip }, () => {
  const work = mkdtempSync(join(tmpdir(), 'use-toolchain-'));
  after(() => rmSync(work, { recursive: true, force: true }));
  const dotnet = (folder, script) => {
    mkdirSync(folder, { recursive: true });
    writeFileSync(join(folder, 'dotnet'), `#!/bin/sh\n${script}\n`);
    chmodSync(join(folder, 'dotnet'), 0o755);
    return folder;
  };
  const home = join(work, 'home');
  const profile = dotnet(join(home, '.dotnet'), 'echo 10.0.405-profile');
  const stale = dotnet(join(work, 'stale'), "echo 'A compatible .NET SDK was not found.' >&2; exit 145");
  const working = dotnet(join(work, 'working'), 'echo 10.0.405-working');
  const run = (first, userHome) => {
    const path = [first, dirname(process.execPath), dirname(pwsh)].join(delimiter);
    const command = `. '${join(root, 'scripts', 'Use-Toolchain.ps1')}'; (Get-Command dotnet).Source; "root=$env:DOTNET_ROOT"; dotnet --version; "exit=$LASTEXITCODE"`;
    let output;
    try {
      output = execFileSync(pwsh, ['-NoProfile', '-NonInteractive', '-Command', command], {
        cwd: root,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { PATH: path, HOME: userHome },
      });
    } catch (error) {
      throw new Error(`${error.message}\n${error.stderr}`, { cause: error });
    }
    return output.trim().split(/\r?\n/);
  };

  it('puts the user-profile SDK first on PATH when the dotnet on PATH fails', () => {
    assert.deepEqual(run(stale, home), [join(profile, 'dotnet'), `root=${profile}`, '10.0.405-profile', 'exit=0']);
  });

  it('leaves a dotnet that works where it is', () => {
    assert.deepEqual(run(working, home), [join(working, 'dotnet'), 'root=', '10.0.405-working', 'exit=0']);
  });

  it('leaves PATH as it was when the user profile holds no SDK either', () => {
    assert.deepEqual(run(stale, join(work, 'empty-home')), [join(stale, 'dotnet'), 'root=', 'exit=145']);
  });
});
