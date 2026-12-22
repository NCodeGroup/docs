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
    /// <summary>
    /// How long a dotnet command may take. A restore from an empty cache ends well within it, and a hung one ends
    /// before the job that builds a site does, so the problem names it.
    /// </summary>
    public TimeSpan CommandLimit { get; init; } = TimeSpan.FromMinutes(5);

    /// <summary>Reads the model of the projects, given from the repository's root with forward slashes.</summary>
    public async Task<ReferenceModel> ReadAsync(IReadOnlyList<string> projects, CancellationToken cancellationToken)
    {
        var references = new References();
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
                var projectPath = problems.PathOf(path);
                var namespaces = new ApiReader(compilation, problems, references).Read();
                packages.Add(new Package(name, projectPath, namespaces));
            }
        }

        return references.Resolve(packages);
    }

    /// <summary>A project's package name and its compilation, or null when it doesn't load or compile.</summary>
    private async Task<(string Name, Compilation Compilation)?> LoadAsync(
        string path,
        CancellationToken cancellationToken
    )
    {
        if (
            await DotnetAsync(path, ["restore", path], cancellationToken) is null
            || await DotnetAsync(path, ["msbuild", path, "-getProperty:PackageId"], cancellationToken)
                is not { } packageId
        )
        {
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

        if (failures.Count > 0)
        {
            return null;
        }

        // A project for several frameworks is one project here for each. The newest has the whole API.
        var project = workspace
            .CurrentSolution.Projects.Where(candidate => candidate.FilePath == path)
            .MaxBy(candidate => FrameworkOf(candidate.Name));
        if (
            project?.ParseOptions is not CSharpParseOptions
            || WithComments(project.Solution).GetProject(project.Id) is not { } commented
            || await commented.GetCompilationAsync(cancellationToken) is not { } compilation
        )
        {
            problems.Add(path, "the project doesn't load as a C# project");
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

        return errors.Count == 0 ? (packageId.Trim(), compilation) : null;
    }

    /// <summary>
    /// The solution with every project's documentation comments read, those of a project the library's own one
    /// references too, whose documentation it can inherit. The compiler reads them only when it is told to.
    /// </summary>
    private static Solution WithComments(Solution solution) =>
        solution.Projects.Aggregate(solution, (changed, project) =>
            project.ParseOptions is CSharpParseOptions options
                ? changed.WithProjectParseOptions(project.Id, options.WithDocumentationMode(DocumentationMode.Diagnose))
                : changed
        );

    /// <summary>
    /// The version in a project's name when it targets several frameworks, such as <c>Name(net8.0)</c>.
    /// </summary>
    private static Version FrameworkOf(string name) =>
        Framework().Match(name) is { Success: true } match ? Version.Parse(match.Groups[1].Value) : new Version();

    [GeneratedRegex(@"\(net(\d+\.\d+)[^)]*\)$")]
    private static partial Regex Framework();

    /// <summary>What a dotnet command on a project prints, or null when it fails or takes too long.</summary>
    private async Task<string?> DotnetAsync(string path, string[] arguments, CancellationToken cancellationToken)
    {
        var start = new ProcessStartInfo("dotnet", arguments)
        {
            WorkingDirectory = root,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
        };
        // No build server outlives the extractor, with the library's files or its output held open.
        start.Environment["MSBUILDDISABLENODEREUSE"] = "1";
        using var limit = CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);
        limit.CancelAfter(CommandLimit);
        using var process = Process.Start(start) ?? throw new InvalidOperationException("dotnet doesn't start.");
        try
        {
            var output = process.StandardOutput.ReadToEndAsync(limit.Token);
            var error = process.StandardError.ReadToEndAsync(limit.Token);
            await process.WaitForExitAsync(limit.Token);
            var text = await output + await error;
            if (process.ExitCode == 0)
            {
                return text;
            }

            problems.Add(path, $"dotnet {arguments[0]} failed:\n{text}");
        }
        catch (OperationCanceledException)
        {
            // What the command started, such as a tool a target runs, would go on without it.
            process.Kill(entireProcessTree: true);
            await process.WaitForExitAsync(CancellationToken.None);
            cancellationToken.ThrowIfCancellationRequested();
            problems.Add(path, $"dotnet {arguments[0]} took longer than {CommandLimit}");
        }

        return null;
    }
}
