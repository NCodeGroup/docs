// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

using System.Collections.Immutable;
using System.Xml.Linq;
using System.Xml.XPath;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace NCode.Docs.Extractor;

/// <summary>
/// Finds the documentation an <c>inheritdoc</c> tag takes (ADR-1048): that of the symbol its <c>cref</c> names, or of
/// the one the declaration overrides or implements. It reads the XML the compiler makes, which a compiled package has
/// too, and in which each <c>cref</c> is a documentation ID, so it means the same in any other comment.
/// </summary>
internal sealed class Inheritance(Compilation compilation)
{
    /// <summary>Reads what a declaration's <c>inheritdoc</c> tag takes.</summary>
    /// <param name="symbol">The declaration.</param>
    /// <param name="named">The symbol the tag's <c>cref</c> names, or null without one.</param>
    /// <param name="path">The tag's <c>path</c>, or null.</param>
    /// <param name="has">The keys of the tags the declaration's own comment has, as <see cref="KeyOf"/> gives them.</param>
    public InheritedDocumentation Read(
        ISymbol symbol,
        ISymbol? named,
        string? path,
        IReadOnlySet<(string Tag, string? Name)> has
    )
    {
        if ((named ?? CandidateOf(symbol)) is not { } candidate)
        {
            return new InheritedDocumentation(
                "",
                null,
                "names nothing to inherit from: the declaration overrides and implements nothing"
            );
        }

        var from = References.NameOf(candidate);
        IReadOnlyList<ISymbol> heirs = [symbol.OriginalDefinition];
        var (content, problem) = named is null
            ? OfCandidate(symbol, candidate, heirs)
            : OfNamed(symbol, candidate, heirs);
        if (problem is not null)
        {
            return new InheritedDocumentation(from, null, InComment(candidate, problem));
        }

        if (content is null)
        {
            return new InheritedDocumentation(from, null, $"takes the documentation of '{from}', which has none");
        }

        (var selected, problem) = Selected(content, path);
        return selected is null
            ? new InheritedDocumentation(
                from,
                null,
                problem ?? $"has the path '{path}', which selects nothing of the documentation of '{from}'"
            )
            : new InheritedDocumentation(from, Lacking(selected, has), null);
    }

    /// <summary>
    /// The problem of an <c>inheritdoc</c> tag that takes the comment of a symbol whose own <c>inheritdoc</c> tag has
    /// the one given.
    /// </summary>
    private static string InComment(ISymbol symbol, string problem) =>
        $"takes the documentation of '{References.NameOf(symbol)}', in which <inheritdoc> {problem}";

    /// <summary>
    /// What tells one tag of a comment from the others: the tag, and the name of what it documents or links to, or null
    /// for a tag that names nothing, such as <c>summary</c>.
    /// </summary>
    public static (string Tag, string? Name) KeyOf(string tag, string? name = null) => (tag, name);

    /// <summary>
    /// The key of a tag as the compiler writes it, whose name is its <c>name</c>, <c>cref</c> or <c>href</c>.
    /// </summary>
    private static (string Tag, string? Name) KeyOf(XElement tag) =>
        KeyOf(
            tag.Name.LocalName,
            ((string?)tag.Attribute("name") ?? (string?)tag.Attribute("cref") ?? (string?)tag.Attribute("href"))
        );

    /// <summary>The tags a comment lacks.</summary>
    private static XElement Lacking(XElement content, IReadOnlySet<(string Tag, string? Name)> has) =>
        new(content.Name, content.Nodes().Where(node => node is not XElement tag || !has.Contains(KeyOf(tag))));

    /// <summary>
    /// The tags a path selects, from the root of the member's comment, or null when it selects none, with the problem of
    /// a path that can't select tags.
    /// </summary>
    private static (XElement? Tags, string? Problem) Selected(XElement content, string? path)
    {
        if (path is null)
        {
            return (content, null);
        }

        // As compilers and editors read it, "/summary" names a tag of the comment, not the root of its document.
        var fromRoot = path.StartsWith('/') && !path.StartsWith("//", StringComparison.Ordinal);
        var document = new XDocument(content);
        List<XElement> tags;
        try
        {
            tags = [.. document.XPathSelectElements(fromRoot ? $"/*{path}" : path)];
        }
        // The first is for a path that is no XPath of nodes, the second for one that selects other nodes than tags.
        catch (Exception exception) when (exception is XPathException or InvalidOperationException)
        {
            return (null, $"has the path '{path}', which is no XPath of tags: {exception.Message}");
        }

        return (tags.Count > 0 ? new XElement(content.Name, tags) : null, null);
    }

    /// <summary>
    /// The member a declaration takes its documentation from without a <c>cref</c>: the one it overrides, the
    /// interface member it implements, or its base class's constructor with the same parameters; for a class, its
    /// base class unless that is <c>object</c>, and otherwise the first interface a type lists.
    /// </summary>
    private static ISymbol? CandidateOf(ISymbol symbol) =>
        symbol switch
        {
            INamedTypeSymbol { BaseType: { SpecialType: SpecialType.None } type, TypeKind: TypeKind.Class } => type,
            INamedTypeSymbol type => type.Interfaces.FirstOrDefault(item => !IsAddedToRecord(item, type)),
            IMethodSymbol { MethodKind: MethodKind.Constructor } constructor =>
                constructor.ContainingType.BaseType?.InstanceConstructors.FirstOrDefault(candidate =>
                    TakesTheSame(candidate, constructor)
                ),
            IMethodSymbol { OverriddenMethod: { } method } => method,
            IPropertySymbol { OverriddenProperty: { } property } => property,
            IEventSymbol { OverriddenEvent: { } raised } => raised,
            _ => symbol
                .ContainingType.AllInterfaces.SelectMany(type => type.GetMembers())
                .FirstOrDefault(member =>
                    SymbolEqualityComparer.Default.Equals(
                        symbol.ContainingType.FindImplementationForInterfaceMember(member),
                        symbol
                    )
                ),
        };

    /// <summary>
    /// Whether an interface of a type is the <see cref="IEquatable{T}"/> of itself that the compiler adds to a record,
    /// whose documentation says nothing of the record.
    /// </summary>
    private static bool IsAddedToRecord(INamedTypeSymbol item, INamedTypeSymbol type) =>
        type.IsRecord
        && item.OriginalDefinition.GetDocumentationCommentId() == "T:System.IEquatable`1"
        && SymbolEqualityComparer.Default.Equals(item.TypeArguments[0], type);

    /// <summary>
    /// Whether two constructors take the same types in the same order, passed in the same way. The names of their
    /// parameters don't count, because a class and its base class can each choose their own.
    /// </summary>
    private static bool TakesTheSame(IMethodSymbol first, IMethodSymbol second) =>
        first.Parameters.Length == second.Parameters.Length
        && first
            .Parameters.Zip(second.Parameters)
            .All(pair =>
                pair.First.RefKind == pair.Second.RefKind
                && SymbolEqualityComparer.Default.Equals(pair.First.Type, pair.Second.Type)
            );

    /// <summary>
    /// The documentation a declaration takes from its <see cref="CandidateOf"/>, in the declaration's names, or null
    /// when that has none, with the problem <see cref="Of"/> gives. A member's parameters take the names of those in
    /// their places, and a type's keep theirs, because a type and its base class each list parameters of their own.
    /// </summary>
    /// <param name="heir">The declaration that takes it.</param>
    /// <param name="candidate">The symbol it is from.</param>
    /// <param name="heirs">Each declaration that takes it, through the others, so a circle ends.</param>
    private (XElement? Content, string? Problem) OfCandidate(
        ISymbol heir,
        ISymbol candidate,
        IReadOnlyList<ISymbol> heirs
    )
    {
        if (candidate is INamedTypeSymbol)
        {
            return OfNamed(heir, candidate, heirs);
        }

        var (content, problem) = Of(candidate, heirs);
        if (content is not null)
        {
            Rename(content, heir, ParametersByPlace(heir, candidate), ArgumentsByPlace(heir, candidate));
        }

        return (content, problem);
    }

    /// <summary>
    /// The documentation a declaration takes from the symbol a <c>cref</c> names, in the declaration's names, or null
    /// when that has none, with the problem <see cref="Of"/> gives. The parameters keep their names, because the two
    /// needn't have the same ones.
    /// </summary>
    /// <param name="heir">The declaration that takes it.</param>
    /// <param name="named">The symbol it is from.</param>
    /// <param name="heirs">Each declaration that takes it, through the others, so a circle ends.</param>
    private (XElement? Content, string? Problem) OfNamed(ISymbol heir, ISymbol named, IReadOnlyList<ISymbol> heirs)
    {
        var (content, problem) = Of(named, heirs);
        if (content is not null)
        {
            Rename(content, heir, ParametersByName(heir, named), ArgumentsOf(named));
        }

        return (content, problem);
    }

    /// <summary>
    /// The whole documentation of a symbol, what its own <c>inheritdoc</c> takes included, in the symbol's own names,
    /// or null when it has none. When the <c>path</c> of that tag, or of one it takes from, can't select tags, it is
    /// null with that problem, because what the symbol's author meant to take isn't known.
    /// </summary>
    /// <param name="symbol">The symbol.</param>
    /// <param name="heirs">Each declaration that takes it, through the others, so a circle ends.</param>
    private (XElement? Content, string? Problem) Of(ISymbol symbol, IReadOnlyList<ISymbol> heirs)
    {
        var original = symbol.OriginalDefinition;
        if (heirs.Contains(original, SymbolEqualityComparer.Default) || ContentOf(original) is not { } content)
        {
            return (null, null);
        }

        if (content.Element("inheritdoc") is { } tag)
        {
            tag.Remove();
            var cref = (string?)tag.Attribute("cref");
            var next = cref is null
                ? CandidateOf(original)
                : DocumentationCommentId.GetFirstSymbolForDeclarationId(cref, compilation);
            IReadOnlyList<ISymbol> through = [.. heirs, original];
            if (next is not null)
            {
                var (inherited, problem) = cref is null
                    ? OfCandidate(original, next, through)
                    : OfNamed(original, next, through);
                if (problem is not null)
                {
                    return (null, InComment(next, problem));
                }

                if (inherited is not null)
                {
                    (var selected, problem) = Selected(inherited, (string?)tag.Attribute("path"));
                    if (problem is not null)
                    {
                        return (null, problem);
                    }

                    var has = content.Elements().Select(KeyOf).ToHashSet();
                    content.Add(Lacking(selected ?? new XElement("doc"), has).Nodes());
                }
            }
        }

        return (content.HasElements ? content : null, null);
    }

    /// <summary>The tags of the comment of a symbol in source or in a compiled package, or null without one.</summary>
    private XElement? ContentOf(ISymbol symbol)
    {
        var xml = symbol.GetDocumentationCommentXml();
        if (string.IsNullOrWhiteSpace(xml))
        {
            return null;
        }

        // The compiler wraps a comment in a member tag, and a package's file gives what is in one. A comment it can't
        // read is an XML comment that says so.
        var content = XElement.Parse($"<doc>{xml}</doc>", LoadOptions.PreserveWhitespace);
        content = content.Element("member") ?? content;
        if (symbol.DeclaringSyntaxReferences.IsEmpty)
        {
            // The library's author can't correct a package's comment, so a reference in it that has no page is text.
            foreach (var tag in content.Descendants("see").ToList())
            {
                if ((string?)tag.Attribute("cref") is { } id && DotnetPages.Of(id) is null)
                {
                    var target = DocumentationCommentId.GetFirstSymbolForDeclarationId(id, compilation);
                    var name = target is null
                        ? id[(id.IndexOf(':', StringComparison.Ordinal) + 1)..]
                        : References.NameOf(target);
                    tag.ReplaceWith(tag.IsEmpty ? new XElement("c", name) : tag.Nodes());
                }
            }
        }

        return content;
    }

    /// <summary>
    /// The name a declaration gives the parameter in the place of each one of a member, by that one's name.
    /// </summary>
    private static Dictionary<string, string> ParametersByPlace(ISymbol heir, ISymbol symbol) =>
        ParametersOf(symbol.OriginalDefinition)
            .Zip(ParametersOf(heir))
            .ToDictionary(pair => pair.First.Name, pair => pair.Second.Name);

    /// <summary>The name of each parameter of a symbol whose name a parameter of a declaration has too.</summary>
    private static Dictionary<string, string> ParametersByName(ISymbol heir, ISymbol symbol) =>
        ParametersOf(symbol.OriginalDefinition)
            .Select(parameter => parameter.Name)
            .Intersect(ParametersOf(heir).Select(parameter => parameter.Name))
            .ToDictionary(name => name);

    /// <summary>
    /// The <see cref="ArgumentsOf"/> a member, each type parameter of a method filled with the one in its place in the
    /// declaration that overrides or implements the method.
    /// </summary>
    private static IEnumerable<(ITypeParameterSymbol Parameter, ITypeSymbol Argument)> ArgumentsByPlace(
        ISymbol heir,
        ISymbol symbol
    ) =>
        ArgumentsOf(symbol)
            .Select(pair =>
                heir is IMethodSymbol method
                && pair.Argument is ITypeParameterSymbol { TypeParameterKind: TypeParameterKind.Method } ofMethod
                    ? (pair.Parameter, method.TypeParameters.ElementAtOrDefault(ofMethod.Ordinal) ?? pair.Argument)
                    : pair
            );

    /// <summary>
    /// Writes documentation in the names of the declaration that takes it. A type parameter the declaration fills is
    /// the type it fills it with. What the declaration lacks is text, never a reference to nothing.
    /// </summary>
    /// <param name="content">The documentation, which this changes.</param>
    /// <param name="heir">The declaration.</param>
    /// <param name="parameters">The declaration's name for each parameter, by its name in the documentation.</param>
    /// <param name="arguments">Each type parameter the documentation can name, with the type that fills it.</param>
    private static void Rename(
        XElement content,
        ISymbol heir,
        Dictionary<string, string> parameters,
        IEnumerable<(ITypeParameterSymbol Parameter, ITypeSymbol Argument)> arguments
    )
    {
        RewriteTags(content, new TagNames("param", "paramref", parameters, new Dictionary<string, string>()));

        var scope = TypeParametersOf(heir).Select(parameter => parameter.Name).ToHashSet();
        Dictionary<string, string> kept = [];
        Dictionary<string, string> filled = [];
        foreach (var (parameter, type) in arguments)
        {
            var name = type.ToDisplayString(SymbolDisplayFormat.MinimallyQualifiedFormat);
            kept.Remove(parameter.Name);
            filled.Remove(parameter.Name);
            (type is ITypeParameterSymbol && scope.Contains(name) ? kept : filled).Add(parameter.Name, name);
        }

        RewriteTags(content, new TagNames("typeparam", "typeparamref", kept, filled));
    }

    /// <summary>
    /// Writes each tag that documents or names a parameter with the parameter's name in the declaration. When the
    /// declaration doesn't have the parameter, a tag that documents it goes, and one that names it in a text becomes
    /// code, so the text still reads.
    /// </summary>
    /// <param name="content">The documentation, which this changes.</param>
    /// <param name="names">The tags to write, and the names to write them with.</param>
    private static void RewriteTags(XElement content, TagNames names)
    {
        foreach (
            var element in content
                .Descendants()
                .Where(item => item.Name == names.Tag || item.Name == names.Reference)
                .ToList()
        )
        {
            var name = (string?)element.Attribute("name") ?? "";
            if (names.Kept.TryGetValue(name, out var own))
            {
                element.SetAttributeValue("name", own);
            }
            else if (element.Name == names.Tag)
            {
                element.Remove();
            }
            else
            {
                element.ReplaceWith(new XElement("c", names.Filled.GetValueOrDefault(name, name)));
            }
        }
    }

    /// <summary>A member's parameters, or those a type's own declaration holds.</summary>
    private static ImmutableArray<IParameterSymbol> ParametersOf(ISymbol symbol) =>
        symbol switch
        {
            IMethodSymbol method => method.Parameters,
            IPropertySymbol property => property.Parameters,
            INamedTypeSymbol { DelegateInvokeMethod: { } invoke } => invoke.Parameters,
            INamedTypeSymbol { ExtensionParameter: { } receiver } => [receiver],
            INamedTypeSymbol type => type.InstanceConstructors.FirstOrDefault(constructor =>
                constructor.DeclaringSyntaxReferences.Any(item => item.GetSyntax() is TypeDeclarationSyntax)
            )?.Parameters
                ?? [],
            _ => [],
        };

    /// <summary>The type parameters a declaration can name, its containing types' first.</summary>
    private static IEnumerable<ITypeParameterSymbol> TypeParametersOf(ISymbol symbol) =>
        (symbol.ContainingType is { } type ? TypeParametersOf(type) : []).Concat(
            symbol switch
            {
                INamedTypeSymbol named => named.TypeParameters,
                IMethodSymbol method => method.TypeParameters,
                _ => [],
            }
        );

    /// <summary>Each type parameter a symbol's comment can name, with the type that fills it.</summary>
    private static IEnumerable<(ITypeParameterSymbol Parameter, ITypeSymbol Argument)> ArgumentsOf(ISymbol symbol) =>
        (symbol.ContainingType is { } type ? ArgumentsOf(type) : []).Concat(
            symbol switch
            {
                INamedTypeSymbol named => named.OriginalDefinition.TypeParameters.Zip(named.TypeArguments),
                IMethodSymbol method => method.OriginalDefinition.TypeParameters.Zip(method.TypeArguments),
                _ => [],
            }
        );
}
