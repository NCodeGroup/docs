// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;

namespace NCode.Docs.Extractor.Tests;

/// <summary>A library of source files in a folder of its own, compiled in memory, without a project.</summary>
internal sealed class Sources : IDisposable
{
    private static readonly IReadOnlyList<MetadataReference> Assemblies =
    [
        .. ((string?)AppContext.GetData("TRUSTED_PLATFORM_ASSEMBLIES") ?? "")
            .Split(Path.PathSeparator)
            .Where(path => Path.GetFileName(path).StartsWith("System.", StringComparison.Ordinal))
            .Select(path => MetadataReference.CreateFromFile(path)),
    ];

    public string Root { get; } = Directory.CreateTempSubdirectory("extractor-").FullName;

    public Problems Problems { get; }

    private List<SyntaxTree> Trees { get; } = [];

    private List<MetadataReference> Packages { get; } = [];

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

    /// <summary>Adds a compiled package the library references, with its documentation file.</summary>
    public Sources AddPackage(string source)
    {
        using var package = new Sources(source);
        using var assembly = new MemoryStream();
        using var documentation = new MemoryStream();
        Assert.True(package.Compile("Package").Emit(assembly, xmlDocumentationStream: documentation).Success);
        Packages.Add(
            MetadataReference.CreateFromImage(
                assembly.ToArray(),
                documentation: XmlDocumentationProvider.CreateFromBytes(documentation.ToArray())
            )
        );
        return this;
    }

    public Compilation Compile(string name = "Library")
    {
        var compilation = CSharpCompilation.Create(
            name,
            Trees,
            [.. Assemblies, .. Packages],
            new CSharpCompilationOptions(
                OutputKind.DynamicallyLinkedLibrary,
                nullableContextOptions: NullableContextOptions.Enable
            )
        );
        Assert.DoesNotContain(compilation.GetDiagnostics(), item => item.Severity == DiagnosticSeverity.Error);
        return compilation;
    }

    /// <summary>The library's types, by name, when nothing stops the extractor.</summary>
    public Dictionary<string, TypeEntry> Read() =>
        Model()
            .Packages.SelectMany(package => package.Namespaces)
            .SelectMany(item => item.Types)
            .ToDictionary(type => type.Name);

    /// <summary>The library's model, when nothing stops the extractor.</summary>
    public ReferenceModel Model()
    {
        var model = Resolve();
        Assert.Empty(Problems.Lines());
        return model;
    }

    /// <summary>What stops the extractor.</summary>
    public IReadOnlyList<string> Fail()
    {
        Resolve();
        return [.. Problems.Lines()];
    }

    private ReferenceModel Resolve()
    {
        var references = new References();
        var namespaces = new ApiReader(Compile(), Problems, references).Read();
        return references.Resolve([new Package("Library", "Library.csproj", namespaces)]);
    }

    public void Dispose() => Directory.Delete(Root, recursive: true);

    /// <summary>A declaration as a reader sees it.</summary>
    public static string Declared(IReadOnlyList<IReadOnlyList<Part>> declaration) =>
        string.Join('\n', declaration.Select(line => string.Concat(line.Select(part => part.Text))));
}
