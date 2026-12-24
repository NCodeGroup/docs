# Copyright © NCode Group
# SPDX-License-Identifier: Apache-2.0

<#
.SYNOPSIS
    Puts the project's Node.js and .NET SDK on PATH in the current PowerShell session.

.DESCRIPTION
    The prelude AGENTS.md's Landing section names: dot-source it, ". ./scripts/Use-Toolchain.ps1", so the PATH change
    stays in your session. It dot-sources .template/Use-Node.ps1, which puts the .node-version release of Node.js on
    PATH or throws. Then it runs "dotnet --version" from the repository root, where global.json selects the SDK. When
    that fails, as it does when the dotnet first on PATH holds no SDK that global.json accepts, such as a machine-wide
    install older than the pin, it tries the user-profile installs that dotnet-install writes: ~/.dotnet, and on
    Windows also $env:LOCALAPPDATA\Microsoft\dotnet. The first whose "dotnet --version" passes goes first on PATH and
    becomes DOTNET_ROOT. It installs nothing: when none passes, it leaves PATH and DOTNET_ROOT as they were, so a
    command that needs the SDK fails with dotnet's own message. It throws only when Use-Node.ps1 does, and it never
    calls exit.

.EXAMPLE
    . ./scripts/Use-Toolchain.ps1
#>
#Requires -Version 7.6

. (Join-Path $PSScriptRoot '../.template/Use-Node.ps1')

$toolchainRoot = Join-Path $PSScriptRoot '..'
# Whether the dotnet on PATH runs an SDK that the repository's global.json accepts.
$toolchainSdkWorks = {
    if (-not (Get-Command dotnet -CommandType Application -ErrorAction Ignore)) { return $false }
    Push-Location -LiteralPath $toolchainRoot
    try {
        $null = dotnet --version 2>&1
        $LASTEXITCODE -eq 0
    } catch {
        $false
    } finally {
        Pop-Location
        $global:LASTEXITCODE = 0
    }
}

if (-not (& $toolchainSdkWorks)) {
    $toolchainCandidates = @(Join-Path $HOME '.dotnet')
    if ($IsWindows -and $env:LOCALAPPDATA) { $toolchainCandidates += Join-Path $env:LOCALAPPDATA 'Microsoft/dotnet' }
    $toolchainPath = $env:PATH
    $toolchainDotnetRoot = $env:DOTNET_ROOT
    foreach ($toolchainCandidate in $toolchainCandidates) {
        $toolchainDotnet = Join-Path $toolchainCandidate ($IsWindows ? 'dotnet.exe' : 'dotnet')
        if (-not (Test-Path -LiteralPath $toolchainDotnet -PathType Leaf)) { continue }
        $env:DOTNET_ROOT = $toolchainCandidate
        $env:PATH = $toolchainCandidate + [IO.Path]::PathSeparator + $toolchainPath
        if (& $toolchainSdkWorks) { break }
        $env:PATH = $toolchainPath
        $env:DOTNET_ROOT = $toolchainDotnetRoot
    }
}

Remove-Variable -Name toolchainRoot, toolchainSdkWorks, toolchainCandidates, toolchainPath, toolchainDotnetRoot, toolchainCandidate, toolchainDotnet -ErrorAction Ignore
