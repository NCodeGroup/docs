// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

using Microsoft.CodeAnalysis;
using static NCode.Docs.Extractor.Lists;

namespace NCode.Docs.Extractor;

/// <summary>
/// What a declaration's documentation comment says. The parameters, the type parameters, the return value and the
/// value are each taken by the entry that shows them, so <see cref="NotTaken"/> names a tag no entry shows.
/// </summary>
internal sealed class DocumentationComment
{
    public required Documentation Documentation { get; set; }

    /// <summary>Whether the comment's inheritdoc tag takes nothing, which has a problem of its own.</summary>
    public bool InheritsNothing { get; set; }

    /// <summary>The comment whose tags fill in for those this one lacks.</summary>
    private DocumentationComment? Inherited { get; set; }

    private Dictionary<string, (Location Location, IReadOnlyList<Block> Content)> Parts { get; } = [];

    private HashSet<string> Taken { get; } = [];

    /// <summary>What tells each tag of the comment from the others, as <see cref="Inheritance.KeyOf"/> gives it.</summary>
    public IReadOnlySet<string> Keys =>
        Parts
            .Keys.Concat((Documentation.Examples ?? []).Select(_ => Inheritance.KeyOf("example")))
            .Concat((Documentation.Exceptions ?? []).Select(item => Inheritance.KeyOf("exception", item.Target.Id)))
            .Concat(
                (Documentation.SeeAlso ?? []).Select(item => Inheritance.KeyOf("seealso", item.Target?.Id ?? item.Href))
            )
            .ToHashSet();

    /// <summary>Keeps a tag, and says whether it is the first of its name.</summary>
    public bool TryAdd(string tag, string? name, Location location, IReadOnlyList<Block> content) =>
        Parts.TryAdd(Inheritance.KeyOf(tag, name), (location, content));

    /// <summary>Adds the tags of another comment, which holds only those this one lacks.</summary>
    public void Inherit(DocumentationComment comment)
    {
        var (own, more) = (Documentation, comment.Documentation);
        Inherited = comment;
        Documentation = new Documentation
        {
            Summary = own.Summary ?? more.Summary,
            Remarks = own.Remarks ?? more.Remarks,
            Examples = own.Examples ?? more.Examples,
            Exceptions = OrNull([.. own.Exceptions ?? [], .. more.Exceptions ?? []]),
            SeeAlso = OrNull([.. own.SeeAlso ?? [], .. more.SeeAlso ?? []]),
        };
    }

    /// <summary>The content of a tag, such as <c>param</c>, for the entry that shows it.</summary>
    public IReadOnlyList<Block>? Take(string tag, string? name = null)
    {
        var key = Inheritance.KeyOf(tag, name);
        Taken.Add(key);
        return Parts.TryGetValue(key, out var part) ? OrNull(part.Content) : Inherited?.Take(tag, name);
    }

    /// <summary>
    /// The tags no entry took, each as it is written. One the comment inherits describes the declaration it is from.
    /// </summary>
    public IEnumerable<(Location Location, string Tag)> NotTaken() =>
        Parts
            .Where(part => !Taken.Contains(part.Key))
            .Select(part =>
                (
                    part.Value.Location,
                    part.Key.Split(' ', 2) is [var tag, var name] ? $"<{tag} name=\"{name}\">" : $"<{part.Key}>"
                )
            );
}
