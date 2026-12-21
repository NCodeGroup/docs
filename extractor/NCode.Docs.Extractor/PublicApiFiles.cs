// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

using Microsoft.CodeAnalysis;

namespace NCode.Docs.Extractor;

/// <summary>
/// Compares a package's types with those its PublicAPI files declare, so a type the extractor missed fails the build
/// (ADR-1043). The files are the public API analyzer's, and this reads only the lines that name a type.
/// </summary>
internal static class PublicApiFiles
{
    public const string Shipped = "PublicAPI.Shipped.txt";
    public const string Unshipped = "PublicAPI.Unshipped.txt";

    private const string Removed = "*REMOVED*";

    // How the analyzer names a type: its namespace, its containing types and its type parameters.
    private static readonly SymbolDisplayFormat Format = new(
        globalNamespaceStyle: SymbolDisplayGlobalNamespaceStyle.Omitted,
        typeQualificationStyle: SymbolDisplayTypeQualificationStyle.NameAndContainingTypesAndNamespaces,
        genericsOptions: SymbolDisplayGenericsOptions.IncludeTypeParameters
    );

    public static void Check(string project, Compilation compilation, Problems problems)
    {
        var files = new[] { Shipped, Unshipped }
            .Select(name => Path.Combine(Path.GetDirectoryName(project) ?? "", name))
            .Where(File.Exists)
            .ToList();
        if (files.Count == 0)
        {
            problems.Add(
                project,
                $"the project has neither {Shipped} nor {Unshipped} beside it, which say what it makes public"
            );
            return;
        }

        var found = ApiReader.TypesOf(compilation).Select(type => type.ToDisplayString(Format)).ToHashSet();
        var lines = files
            .SelectMany(file => File.ReadLines(file).Select((text, index) => (file, text, line: index + 1)))
            .ToList();
        var removed = lines
            .Where(entry => entry.text.StartsWith(Removed, StringComparison.Ordinal))
            .Select(entry => entry.text[Removed.Length..].Trim())
            .ToHashSet();
        foreach (var (file, text, line) in lines)
        {
            if (TypeOf(text) is { } type && !found.Contains(type) && !removed.Contains(text.Trim()))
            {
                problems.Add(
                    file,
                    $"declares the public type '{type}', which the reference model of {problems.PathOf(project)} lacks",
                    line
                );
            }
        }
    }

    /// <summary>The type a line declares, or null for a member, a removal, a type of another assembly or a directive.</summary>
    private static string? TypeOf(string line)
    {
        var text = line.Trim();
        // An experimental type's line starts with its diagnostic ID in brackets.
        if (text.StartsWith('[') && text.IndexOf(']', StringComparison.Ordinal) is var end and > 0)
        {
            text = text[(end + 1)..].Trim();
        }

        return
            text.Length == 0
            || text[0] is '#' or '*' or '('
            || text.Contains('(', StringComparison.Ordinal)
            || text.Contains(" -> ", StringComparison.Ordinal)
            ? null
            : text.TrimStart('~');
    }
}
