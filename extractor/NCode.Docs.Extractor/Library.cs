// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

using System.Diagnostics;
using System.Globalization;
using System.Text.RegularExpressions;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.MSBuild;

namespace NCode.Docs.Extractor;

/// <summary>Loads a library's projects with the .NET SDK its own global.json names (ADR-1040).</summary>
internal sealed partial class Library(string root, Problems problems)
{
    /// <summary>Reads the model of the projects, given from the repository's root with forward slashes.</summary>
    public async Task<ReferenceModel> ReadAsync(IReadOnlyList<string> projects, CancellationToken cancellationToken)
    {
        List<Package> packages = [];
        foreach (var project in projects)
        {
            var path = Path.GetFullPath(Path.Combine(root, project));
            if (!problems.IsInside(path) || !File.Exists(path))
            {
                problems.Add(path, "no such project in the repository");
            }
            else if (await LoadAsync(path, cancellationToken) is var (name, compilation))
            {
                PublicApiFiles.Check(path, compilation, problems);
                packages.Add(new Package(name, problems.PathOf(path), new ApiReader(compilation, problems).Read()));
            }
        }

        return new ReferenceModel(ReferenceModel.CurrentVersion, packages);
    }

    /// <summary>A project's package name and its compilation, or null when it doesn't load or compile.</summary>
    private async Task<(string Name, Compilation Compilation)?> LoadAsync(
        string path,
        CancellationToken cancellationToken
    )
    {
        var (exitCode, output) = await DotnetAsync(["restore", path], cancellationToken);
        if (exitCode != 0)
        {
            problems.Add(path, $"dotnet restore failed:\n{output}");
            return null;
        }

        (exitCode, output) = await DotnetAsync(["msbuild", path, "-getProperty:PackageId"], cancellationToken);
        if (exitCode != 0)
        {
            problems.Add(path, $"dotnet msbuild failed:\n{output}");
            return null;
        }

        using var workspace = MSBuildWorkspace.Create();
        List<string> failures = [];
        using var registration = workspace.RegisterWorkspaceFailedHandler(failed =>
        {
            if (failed.Diagnostic.Kind == WorkspaceDiagnosticKind.Failure)
            {
                failures.Add(failed.Diagnostic.Message);
            }
        });
        await workspace.OpenProjectAsync(path, cancellationToken: cancellationToken);
        foreach (var failure in failures)
        {
            problems.Add(path, $"the project doesn't load: {failure}");
        }

        // A project for several frameworks is one project here for each. The newest has the whole API.
        var project = workspace
            .CurrentSolution.Projects.Where(candidate => candidate.FilePath == path)
            .MaxBy(candidate => FrameworkOf(candidate.Name));
        if (failures.Count > 0 || project?.ParseOptions is not CSharpParseOptions options)
        {
            return null;
        }

        // The compiler looks for mistakes in documentation comments only when it is told to.
        project = project.WithParseOptions(options.WithDocumentationMode(DocumentationMode.Diagnose));
        if (await project.GetCompilationAsync(cancellationToken) is not { } compilation)
        {
            return null;
        }

        var errors = compilation
            .GetDiagnostics(cancellationToken)
            .Where(diagnostic => diagnostic.Severity == DiagnosticSeverity.Error && !diagnostic.IsWarningAsError)
            .ToList();
        foreach (var error in errors)
        {
            var message = $"{error.Id}: {error.GetMessage(CultureInfo.InvariantCulture)}";
            if (error.Location.IsInSource)
            {
                problems.Add(error.Location, message);
            }
            else
            {
                problems.Add(path, message);
            }
        }

        return errors.Count == 0 ? (output.Trim(), compilation) : null;
    }

    /// <summary>The version in a project's name when it targets several frameworks, such as <c>Name(net8.0)</c>.</summary>
    private static Version FrameworkOf(string name) =>
        Framework().Match(name) is { Success: true } match ? Version.Parse(match.Groups[1].Value) : new Version();

    [GeneratedRegex(@"\(net(\d+\.\d+)[^)]*\)$")]
    private static partial Regex Framework();

    private async Task<(int ExitCode, string Output)> DotnetAsync(
        string[] arguments,
        CancellationToken cancellationToken
    )
    {
        var start = new ProcessStartInfo("dotnet", arguments)
        {
            WorkingDirectory = root,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
        };
        // No build server outlives the extractor, with the library's files or its output held open.
        start.Environment["MSBUILDDISABLENODEREUSE"] = "1";
        using var process = Process.Start(start) ?? throw new InvalidOperationException("dotnet doesn't start.");
        var output = process.StandardOutput.ReadToEndAsync(cancellationToken);
        var error = process.StandardError.ReadToEndAsync(cancellationToken);
        await process.WaitForExitAsync(cancellationToken);
        return (process.ExitCode, await output + await error);
    }
}
