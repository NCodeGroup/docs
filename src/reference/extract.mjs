// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

// Runs the extractor for a site whose configuration names its projects (ADR-1040, ADR-1051): it finds the global.json
// files that name the .NET SDKs, says which SDK is missing, builds the tool in the run's folder, and has it write the
// reference model there. src/reference/model.mjs then reads the model.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { toolchainRoot } from '../library.mjs';

/** The extractor's project, from the toolchain's root. */
const EXTRACTOR = 'extractor/NCode.Docs.Extractor';
/**
 * How long building the extractor, or running it, may take. The extractor itself stops a dotnet command on a project
 * after five minutes, so this ends only what hangs elsewhere.
 */
const LIMIT = 15 * 60_000;
/** How much dotnet may print, in bytes, before it is stopped: far more than the errors of a large library. */
const OUTPUT_LIMIT = 64 * 1024 * 1024;

/**
 * The global.json dotnet reads for a folder, the nearest one from the folder up, and the SDK it asks for.
 * @param {string} folder
 * @returns {{ file: string, version: string, rollForward: string | undefined } | undefined} Undefined when no
 *   global.json names an SDK's version.
 * @throws {Error} When the file is not JSON.
 */
export function sdkOf(folder) {
  for (let current = folder; ; current = dirname(current)) {
    const file = join(current, 'global.json');
    if (existsSync(file)) {
      let sdk;
      try {
        // dotnet takes comments in the file, and JSON.parse takes neither them nor a byte order mark.
        const text = readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
        ({ sdk } = JSON.parse(text.replace(/("(?:[^"\\]|\\.)*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, '$1')));
      } catch (error) {
        throw new Error(`${file} is not valid JSON: ${error.message}`, { cause: error });
      }
      return sdk?.version ? { file, version: sdk.version, rollForward: sdk.rollForward } : undefined;
    }
    if (dirname(current) === current) return undefined;
  }
}

/**
 * The SDKs a site's API reference needs: the one that loads the library's projects, and the one that builds the
 * extractor when it is another.
 * @param {{ root: string, configName: string, config: { apiReference?: object } }} library
 * @param {string} [toolchain] The toolchain's folder, whose global.json names the extractor's SDK.
 * @returns {{ library?: ReturnType<typeof sdkOf>, extractor?: ReturnType<typeof sdkOf> }} Neither, for a site that
 *   turns no reference on.
 * @throws {Error} When no global.json names the library's SDK, or the toolchain's names none.
 */
export function referenceSdks(library, toolchain = toolchainRoot) {
  if (!library.config.apiReference) return {};
  const own = sdkOf(library.root);
  if (!own)
    throw new Error(
      `${library.configName} turns the API reference on with "apiReference", and no global.json names the .NET SDK that loads the library's projects: write one at the repository's root, with that SDK as its sdk.version.`,
    );
  const tool = sdkOf(toolchain);
  if (!tool)
    throw new Error(
      `${join(toolchain, 'global.json')} names no .NET SDK, and the toolchain's extractor is built with the one it names: give it an sdk.version.`,
    );
  const same = own.version === tool.version && own.rollForward === tool.rollForward;
  return { library: own, extractor: same ? undefined : tool };
}

/** Runs dotnet in a folder, whose global.json picks the SDK, and leaves no build server behind. */
function dotnet(args, cwd, environment) {
  const env = {
    ...environment,
    DOTNET_CLI_TELEMETRY_OPTOUT: '1',
    DOTNET_NOLOGO: '1',
    MSBUILDDISABLENODEREUSE: '1',
    UseSharedCompilation: 'false',
  };
  const { error, status, stdout, stderr } = spawnSync('dotnet', args, {
    cwd,
    env,
    encoding: 'utf8',
    maxBuffer: OUTPUT_LIMIT,
    timeout: LIMIT,
  });
  return { error, ok: !error && status === 0, output: `${stdout ?? ''}${stderr ?? ''}`.trim() };
}

/**
 * Stops the command when dotnet or an SDK the reference needs is missing, naming each missing SDK's version and the
 * global.json that asks for it, so a machine that lacks both learns so at once.
 * @param {Parameters<typeof referenceSdks>[0]} library
 * @param {Record<string, string | undefined>} environment
 * @throws {Error}
 */
export function checkSdks(library, environment) {
  const sdks = referenceSdks(library);
  const missing = [];
  for (const [sdk, folder, use] of [
    [sdks.library, library.root, "loads the library's projects"],
    [sdks.extractor, toolchainRoot, "builds the toolchain's extractor"],
  ]) {
    if (!sdk) continue;
    const { error, ok, output } = dotnet(['--version'], folder, environment);
    if (ok) continue;
    const asked = `${sdk.version}${sdk.rollForward ? ` (rollForward ${sdk.rollForward})` : ''}`;
    const found =
      error?.code === 'ENOENT' ? 'there is no dotnet on PATH' : `dotnet finds none here:\n${error?.message ?? output}`;
    missing.push(
      `The site's API reference needs the .NET SDK ${asked}, which ${sdk.file} asks for and which ${use}. Install it from https://dotnet.microsoft.com/download: ${found}`,
    );
  }
  if (missing.length > 0) throw new Error(missing.join('\n\n'));
}

/**
 * Builds the extractor and has it write the library's reference model.
 * @param {{ root: string, config: { apiReference: { projects: string[] } } }} library
 * @param {string} run The run's folder, which gets the model and, while the extractor runs, its build.
 * @param {Record<string, string | undefined>} environment
 * @returns {string} The model's file.
 * @throws {Error} When the extractor does not build, or the library's code or documentation stops it, with what it says.
 */
export function writeReference(library, run, environment) {
  // Built in the run's folder, so two commands never write one build (ADR-1017), and removed before Astro watches it.
  const artifacts = join(run, 'extractor');
  const tool = join(artifacts, 'tool');
  try {
    // A new advisory on one of the extractor's packages, or a newer SDK's new warning, fails this repository's own
    // checks and never a library's site.
    const settings = ['-p:NuGetAudit=false', '-p:TreatWarningsAsErrors=false', '--verbosity', 'quiet'];
    const folders = ['--artifacts-path', artifacts, '--output', tool];
    const built = dotnet(['build', EXTRACTOR, ...folders, ...settings], toolchainRoot, environment);
    if (!built.ok)
      throw new Error(`The API reference's extractor does not build:\n${built.error?.message ?? built.output}`);
    const model = join(run, 'api-reference.json');
    const projects = library.config.apiReference.projects.flatMap((project) => ['--project', project]);
    const written = dotnet(
      [join(tool, 'NCode.Docs.Extractor.dll'), '--root', library.root, '--output', model, ...projects],
      toolchainRoot,
      environment,
    );
    if (!written.ok)
      throw new Error(written.error ? `The extractor did not finish: ${written.error.message}` : written.output);
    return model;
  } finally {
    rmSync(artifacts, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}
