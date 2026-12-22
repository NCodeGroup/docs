// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

using System.Text.Json.Serialization;

namespace NCode.Docs.Extractor;

// The reference model, as schema/api-reference.schema.json describes it (ADR-1041). A part an entry doesn't have is
// null, which the JSON leaves out, and never an empty list.

/// <summary>
/// The API of a library's packages. <paramref name="Links"/> holds the page of each .NET type and member it names that
/// has one, once however many entries name it.
/// </summary>
internal sealed record ReferenceModel(int Version, IReadOnlyList<Package> Packages, IReadOnlyList<PageLink>? Links)
{
    /// <summary>The version of the format this extractor writes.</summary>
    public const int CurrentVersion = 2;
}

/// <summary>The page on learn.microsoft.com of a .NET type or member the model names.</summary>
internal sealed record PageLink(string Id, string Href);

internal sealed record Package(string Name, string Project, IReadOnlyList<Namespace> Namespaces);

internal sealed record Namespace(string Name, IReadOnlyList<TypeEntry> Types);

/// <summary>A type a package's user can reach, with its members and the extension blocks it declares.</summary>
internal sealed record TypeEntry
{
    public required string Id { get; init; }
    public required string Name { get; init; }
    public string? ContainingType { get; init; }
    public required string Kind { get; init; }
    public bool? Static { get; init; }
    public required IReadOnlyList<IReadOnlyList<Part>> Declaration { get; init; }
    public Obsolete? Obsolete { get; init; }
    public Experimental? Experimental { get; init; }
    public IReadOnlyList<TypeParameter>? TypeParameters { get; init; }
    public IReadOnlyList<Parameter>? Parameters { get; init; }
    public Result? Returns { get; init; }
    public IReadOnlyList<Part>? BaseType { get; init; }
    public IReadOnlyList<IReadOnlyList<Part>>? Interfaces { get; init; }
    public required Documentation Documentation { get; init; }
    public required Source Source { get; init; }
    public IReadOnlyList<Member>? Members { get; init; }
    public IReadOnlyList<ExtensionBlock>? Extensions { get; init; }

    /// <summary>The IDs of the library's extension blocks whose receiver the type is.</summary>
    public IReadOnlyList<string>? ExtendedBy { get; init; }
}

internal sealed record ExtensionBlock
{
    public required string Id { get; init; }
    public required IReadOnlyList<IReadOnlyList<Part>> Declaration { get; init; }
    public IReadOnlyList<TypeParameter>? TypeParameters { get; init; }
    public required Parameter Receiver { get; init; }
    public Documentation? Documentation { get; init; }
    public required Source Source { get; init; }
    public required IReadOnlyList<Member> Members { get; init; }
}

internal sealed record Member
{
    public required string Id { get; init; }
    public required string Name { get; init; }
    public required string Kind { get; init; }
    public bool? Static { get; init; }
    public required IReadOnlyList<IReadOnlyList<Part>> Declaration { get; init; }
    public string? Constant { get; init; }
    public Obsolete? Obsolete { get; init; }
    public Experimental? Experimental { get; init; }
    public IReadOnlyList<TypeParameter>? TypeParameters { get; init; }
    public IReadOnlyList<Parameter>? Parameters { get; init; }
    public Result? Value { get; init; }
    public Result? Returns { get; init; }
    public required Documentation Documentation { get; init; }
    public required Source Source { get; init; }
}

/// <summary>A run of C# code of one kind; <paramref name="Id"/> is the documentation ID of the type it names.</summary>
internal sealed record Part(string Kind, string Text, string? Id = null);

internal sealed record Obsolete(string? Message, bool? Error);

internal sealed record Experimental(string DiagnosticId, string? Message);

internal sealed record TypeParameter(string Name, IReadOnlyList<Block>? Documentation);

/// <summary>A parameter, or the receiver of an extension block, which has no name when it names a type alone.</summary>
internal sealed record Parameter(
    string? Name,
    string? Modifier,
    IReadOnlyList<Part> Type,
    IReadOnlyList<Block>? Documentation
);

/// <summary>The type of a value, and what the documentation says of the value.</summary>
internal sealed record Result(IReadOnlyList<Part> Type, IReadOnlyList<Block>? Documentation);

internal sealed record Source(string File, int FirstLine, int LastLine);

/// <summary>
/// What a declaration's comment says of the whole declaration, what the comment inherits included. What it says of a
/// part, such as a parameter or the returned value, is with that part.
/// </summary>
internal sealed record Documentation
{
    public IReadOnlyList<Block>? Summary { get; init; }
    public IReadOnlyList<Block>? Remarks { get; init; }
    public IReadOnlyList<IReadOnlyList<Block>>? Examples { get; init; }
    public IReadOnlyList<ExceptionEntry>? Exceptions { get; init; }

    [JsonPropertyName("seealso")]
    public IReadOnlyList<SeeAlso>? SeeAlso { get; init; }
}

/// <summary>
/// What a <c>cref</c> names: its documentation ID, and its name as C# writes it, for text that has no other.
/// </summary>
internal sealed record Target(string Id, string Name);

/// <summary>An exception a declaration throws, and what the documentation says of when it does.</summary>
internal sealed record ExceptionEntry(Target Target, IReadOnlyList<Block>? Documentation);

/// <summary>
/// A link to what <paramref name="Target"/> names, or to a page by its <paramref name="Href"/>: it has one of the two.
/// </summary>
internal sealed record SeeAlso(Target? Target, string? Href, IReadOnlyList<Inline>? Content);

[JsonPolymorphic(TypeDiscriminatorPropertyName = "kind")]
[JsonDerivedType(typeof(Paragraph), "paragraph")]
[JsonDerivedType(typeof(CodeBlock), "codeBlock")]
[JsonDerivedType(typeof(DocumentationList), "list")]
internal abstract record Block;

internal sealed record Paragraph(IReadOnlyList<Inline> Content) : Block;

internal sealed record CodeBlock(string? Language, string Text) : Block;

internal sealed record DocumentationList(string Style, ListItem? Header, IReadOnlyList<ListItem> Items) : Block;

internal sealed record ListItem(IReadOnlyList<Block>? Term, IReadOnlyList<Block>? Description);

[JsonPolymorphic(TypeDiscriminatorPropertyName = "kind")]
[JsonDerivedType(typeof(Text), "text")]
[JsonDerivedType(typeof(InlineCode), "code")]
[JsonDerivedType(typeof(Strong), "strong")]
[JsonDerivedType(typeof(Emphasis), "emphasis")]
[JsonDerivedType(typeof(LineBreak), "break")]
[JsonDerivedType(typeof(Keyword), "keyword")]
[JsonDerivedType(typeof(Reference), "see")]
[JsonDerivedType(typeof(Link), "link")]
[JsonDerivedType(typeof(ParameterReference), "paramref")]
[JsonDerivedType(typeof(TypeParameterReference), "typeparamref")]
internal abstract record Inline;

internal sealed record Text([property: JsonPropertyName("text")] string Value) : Inline;

internal sealed record InlineCode(string Text) : Inline;

internal sealed record Strong(IReadOnlyList<Inline> Content) : Inline;

internal sealed record Emphasis(IReadOnlyList<Inline> Content) : Inline;

internal sealed record LineBreak : Inline;

/// <summary>A word of C#, such as <c>null</c>, that <c>see langword</c> names.</summary>
internal sealed record Keyword(string Text) : Inline;

/// <summary>
/// What a <c>cref</c> in a text names, and the text its author wrote for it, without which the target's name is shown.
/// </summary>
internal sealed record Reference(Target Target, IReadOnlyList<Inline>? Content) : Inline;

internal sealed record Link(string Href, IReadOnlyList<Inline>? Content) : Inline;

internal sealed record ParameterReference(string Name) : Inline;

internal sealed record TypeParameterReference(string Name) : Inline;
