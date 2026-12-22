// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

using System.Collections.Frozen;
using System.IO.Compression;

namespace NCode.Docs.Extractor;

/// <summary>
/// The page of each .NET type and member on learn.microsoft.com, from the toolchain's copy of the cross-reference map
/// Microsoft publishes (ADR-1047), which <c>scripts/dotnet-pages.mjs</c> writes.
/// </summary>
internal static class DotnetPages
{
    /// <summary>What the address of each page starts with, which the copy leaves out.</summary>
    private const string Site = "https://learn.microsoft.com/dotnet/api/";

    /// <summary>The rest of each page's address by documentation ID, read when the first page is asked for.</summary>
    private static readonly Lazy<FrozenDictionary<string, string>> Pages = new(Read);

    /// <summary>The address of the page that documents an ID, or null when the map has none.</summary>
    public static string? Of(string id) => Pages.Value.TryGetValue(id, out var page) ? Site + page : null;

    /// <summary>Reads the copy built into the extractor, each line of which is an ID, a tab and its page.</summary>
    private static FrozenDictionary<string, string> Read()
    {
        using var copy = typeof(DotnetPages).Assembly.GetManifestResourceStream("pages.tsv.br")
            ?? throw new InvalidOperationException("The extractor is built without vendor/dotnet/pages.tsv.br.");
        using var reader = new StreamReader(new BrotliStream(copy, CompressionMode.Decompress));
        var pages = new Dictionary<string, string>(StringComparer.Ordinal);
        while (reader.ReadLine() is { } line)
        {
            var tab = line.IndexOf('\t', StringComparison.Ordinal);
            pages.Add(line[..tab], line[(tab + 1)..]);
        }

        return pages.ToFrozenDictionary(StringComparer.Ordinal);
    }
}
