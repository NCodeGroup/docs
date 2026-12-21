// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

using Microsoft.CodeAnalysis;

namespace NCode.Docs.Extractor;

/// <summary>
/// What a declaration's documentation comment says. The parameters, the type parameters, the return value and the
/// value are each taken by the entry that shows them, so <see cref="NotTaken"/> names a tag no entry shows.
/// </summary>
internal sealed class DocumentationComment
{
    public required Documentation Documentation { get; init; }

    private Dictionary<string, (Location Location, IReadOnlyList<Block> Content)> Parts { get; } = [];

    private HashSet<string> Taken { get; } = [];

    /// <summary>Keeps a tag, and says whether it is the first of its name.</summary>
    public bool TryAdd(string tag, string? name, Location location, IReadOnlyList<Block> content) =>
        Parts.TryAdd(KeyOf(tag, name), (location, content));

    /// <summary>The content of a tag, such as <c>param</c>, for the entry that shows it.</summary>
    public IReadOnlyList<Block>? Take(string tag, string? name = null)
    {
        var key = KeyOf(tag, name);
        Taken.Add(key);
        return Parts.TryGetValue(key, out var part) && part.Content.Count > 0 ? part.Content : null;
    }

    /// <summary>The tags no entry took, each as it is written.</summary>
    public IEnumerable<(Location Location, string Tag)> NotTaken() =>
        Parts.Where(part => !Taken.Contains(part.Key)).Select(part => (part.Value.Location, part.Key));

    private static string KeyOf(string tag, string? name) => name is null ? $"<{tag}>" : $"<{tag} name=\"{name}\">";
}
