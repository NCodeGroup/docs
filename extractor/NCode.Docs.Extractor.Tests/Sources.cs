// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;

namespace NCode.Docs.Extractor.Tests;

/// <summary>A library of source files in a folder of its own, compiled in memory, without a project.</summary>
internal sealed class Sources : IDisposable
{
    private static readonly IReadOnlyList<MetadataReference> References =
    [
        .. ((string?)AppContext.GetData("TRUSTED_PLATFORM_ASSEMBLIES") ?? "")
            .Split(Path.PathSeparator)
            .Where(path => Path.GetFileName(path).StartsWith("System.", StringComparison.Ordinal))
            .Select(path => MetadataReference.CreateFromFile(path)),
    ];

    public string Root { get; } = Directory.CreateTempSubdirectory("extractor-").FullName;

    public Problems Problems { get; }

    private List<SyntaxTree> Trees { get; } = [];

    public Sources(params string[] files)
    {
        Problems = new Problems(Root);
        foreach (var source in files)
        {
            Add($"File{Trees.Count + 1}.cs", source);
        }
    }

    /// <summary>Adds a source file, or one that is on no disk, as a generator's is.</summary>
    public Sources Add(string name, string source, bool onDisk = true)
    {
        var path = Path.Combine(Root, name);
        if (onDisk)
        {
            File.WriteAllText(path, source);
        }

        var options = new CSharpParseOptions(LanguageVersion.Latest, DocumentationMode.Diagnose);
        Trees.Add(CSharpSyntaxTree.ParseText(source, options, path));
        return this;
    }

    public Compilation Compile()
    {
        var compilation = CSharpCompilation.Create(
            "Library",
            Trees,
            References,
            new CSharpCompilationOptions(
                OutputKind.DynamicallyLinkedLibrary,
                nullableContextOptions: NullableContextOptions.Enable
            )
        );
        Assert.DoesNotContain(compilation.GetDiagnostics(), item => item.Severity == DiagnosticSeverity.Error);
        return compilation;
    }

    /// <summary>The library's types, by name, when nothing stops the extractor.</summary>
    public Dictionary<string, TypeEntry> Read()
    {
        var types = new ApiReader(Compile(), Problems)
            .Read()
            .SelectMany(item => item.Types)
            .ToDictionary(type => type.Name);
        Assert.Empty(Problems.Lines());
        return types;
    }

    /// <summary>What stops the extractor.</summary>
    public IReadOnlyList<string> Fail()
    {
        new ApiReader(Compile(), Problems).Read();
        return [.. Problems.Lines()];
    }

    public void Dispose() => Directory.Delete(Root, recursive: true);

    /// <summary>A declaration as a reader sees it.</summary>
    public static string Declared(IReadOnlyList<IReadOnlyList<Part>> declaration) =>
        string.Join('\n', declaration.Select(line => string.Concat(line.Select(part => part.Text))));
}
