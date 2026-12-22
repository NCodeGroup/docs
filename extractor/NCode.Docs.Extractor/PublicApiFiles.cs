// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

using System.Text;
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

    // UTF-8 with or without a byte order mark, which fails on a byte that isn't, instead of garbling a type's name.
    private static readonly UTF8Encoding Utf8 = new(encoderShouldEmitUTF8Identifier: true, throwOnInvalidBytes: true);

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

        var lines = new List<(string file, string text, int line)>();
        var unreadable = false;
        foreach (var file in files)
        {
            if (LinesOf(file) is { } texts)
            {
                lines.AddRange(texts.Select((text, index) => (file, text, index + 1)));
            }
            else
            {
                problems.Add(file, "the file isn't valid UTF-8");
                unreadable = true;
            }
        }

        // One file can remove a type the other declares, so neither says enough without the other.
        if (unreadable)
        {
            return;
        }

        var found = ApiReader.TypesOf(compilation).Select(type => type.ToDisplayString(Format)).ToHashSet();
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

    /// <summary>The lines of a file, or null when it isn't valid UTF-8.</summary>
    private static List<string>? LinesOf(string file)
    {
        // Detecting the encoding would read a file with a byte order mark as UTF-8 that garbles, or as UTF-16.
        using var reader = new StreamReader(file, Utf8, detectEncodingFromByteOrderMarks: false);
        List<string> lines = [];
        try
        {
            while (reader.ReadLine() is { } line)
            {
                lines.Add(line);
            }
        }
        catch (DecoderFallbackException)
        {
            return null;
        }

        return lines;
    }

    /// <summary>
    /// The type a line declares, or null for a member, a removal, a type of another assembly or a directive.
    /// </summary>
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
