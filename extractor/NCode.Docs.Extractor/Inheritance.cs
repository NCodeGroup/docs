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
    /// <summary>What a comment takes, or why it takes nothing.</summary>
    /// <param name="From">The symbol the documentation is from.</param>
    /// <param name="Content">The tags, or null with a <paramref name="Problem"/>.</param>
    /// <param name="Problem">Why there are none.</param>
    public sealed record Result(string From, XElement? Content, string? Problem);

    /// <summary>Reads what a declaration's <c>inheritdoc</c> tag takes.</summary>
    /// <param name="symbol">The declaration.</param>
    /// <param name="named">The symbol the tag's <c>cref</c> names, or null without one.</param>
    /// <param name="path">The tag's <c>path</c>, or null.</param>
    /// <param name="has">The keys of the tags the declaration's own comment has, as <see cref="KeyOf"/> gives them.</param>
    public Result Read(ISymbol symbol, ISymbol? named, string? path, IReadOnlySet<string> has)
    {
        if ((named ?? CandidateOf(symbol)) is not { } candidate)
        {
            return new Result(
                "",
                null,
                "names nothing to inherit from: the declaration overrides and implements nothing"
            );
        }

        var from = References.NameOf(candidate);
        if (Of(symbol, candidate, named is not null, [symbol.OriginalDefinition]) is not { } content)
        {
            return new Result(from, null, $"takes the documentation of '{from}', which has none");
        }

        try
        {
            return Selected(content, path) is { } selected
                ? new Result(from, Lacking(selected, has), null)
                : new Result(
                    from,
                    null,
                    $"has the path '{path}', which selects nothing of the documentation of '{from}'"
                );
        }
        catch (Exception exception) when (exception is XPathException or InvalidOperationException)
        {
            return new Result(from, null, $"has the path '{path}', which is no XPath of tags: {exception.Message}");
        }
    }

    /// <summary>What tells one tag of a comment from the others of its name.</summary>
    public static string KeyOf(string tag, string? name = null) => name is null ? tag : $"{tag} {name}";

    private static string KeyOf(XElement tag) =>
        KeyOf(
            tag.Name.LocalName,
            ((string?)tag.Attribute("name") ?? (string?)tag.Attribute("cref") ?? (string?)tag.Attribute("href"))
        );

    /// <summary>The tags a comment lacks.</summary>
    private static XElement Lacking(XElement content, IReadOnlySet<string> has) =>
        new(content.Name, content.Nodes().Where(node => node is not XElement tag || !has.Contains(KeyOf(tag))));

    /// <summary>The tags a path selects, from the root of the member's comment, or null when it selects none.</summary>
    private static XElement? Selected(XElement content, string? path)
    {
        if (path is null)
        {
            return content;
        }

        // As compilers and editors read it, "/summary" names a tag of the comment, not the root of its document.
        var fromRoot = path.StartsWith('/') && !path.StartsWith("//", StringComparison.Ordinal);
        var tags = new XDocument(content).XPathSelectElements(fromRoot ? $"/*{path}" : path).ToList();
        return tags.Count > 0 ? new XElement(content.Name, tags) : null;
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

    private static bool TakesTheSame(IMethodSymbol first, IMethodSymbol second) =>
        first.Parameters.Length == second.Parameters.Length
        && first
            .Parameters.Zip(second.Parameters)
            .All(pair =>
                pair.First.RefKind == pair.Second.RefKind
                && SymbolEqualityComparer.Default.Equals(pair.First.Type, pair.Second.Type)
            );

    /// <summary>
    /// The whole documentation of a symbol, what its own <c>inheritdoc</c> takes included, in the names of the
    /// declaration that takes it, or null when it has none.
    /// </summary>
    /// <param name="heir">The declaration that takes it.</param>
    /// <param name="symbol">The symbol.</param>
    /// <param name="byName">Whether a cref names the symbol, whose parameters then keep their names.</param>
    /// <param name="heirs">Each declaration that takes it, through the others, so a circle ends.</param>
    private XElement? Of(ISymbol heir, ISymbol symbol, bool byName, IReadOnlyList<ISymbol> heirs)
    {
        var original = symbol.OriginalDefinition;
        if (heirs.Contains(original, SymbolEqualityComparer.Default) || ContentOf(original) is not { } content)
        {
            return null;
        }

        if (content.Element("inheritdoc") is { } tag)
        {
            tag.Remove();
            var cref = (string?)tag.Attribute("cref");
            var next = cref is null
                ? CandidateOf(original)
                : DocumentationCommentId.GetFirstSymbolForDeclarationId(cref, compilation);
            if (next is not null && Of(original, next, cref is not null, [.. heirs, original]) is { } inherited)
            {
                var has = content.Elements().Select(KeyOf).ToHashSet();
                content.Add(
                    Lacking(Selected(inherited, (string?)tag.Attribute("path")) ?? new XElement("doc"), has).Nodes()
                );
            }
        }

        if (!content.HasElements)
        {
            return null;
        }

        Rename(content, heir, symbol, byName || symbol is INamedTypeSymbol);
        return content;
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
    /// Writes documentation in the names of the declaration that takes it. A base member's parameters have the names
    /// the declaration gives those in their places, and a type's, or a symbol's that a cref names, the ones of the same
    /// name. A type parameter the declaration fills is the type it fills it with. What the declaration lacks is text,
    /// never a reference to nothing.
    /// </summary>
    private static void Rename(XElement content, ISymbol heir, ISymbol symbol, bool byName)
    {
        var own = ParametersOf(heir).Select(parameter => parameter.Name).ToList();
        var parameters = ParametersOf(symbol.OriginalDefinition)
            .Select(
                (parameter, index) => (parameter.Name, Own: byName ? parameter.Name : own.ElementAtOrDefault(index))
            )
            .Where(pair => pair.Own is not null && own.Contains(pair.Own))
            .ToDictionary(pair => pair.Name, pair => pair.Own ?? "");
        Rename(content, "param", "paramref", parameters, []);

        var scope = TypeParametersOf(heir).Select(parameter => parameter.Name).ToHashSet();
        Dictionary<string, string> kept = [];
        Dictionary<string, string> filled = [];
        foreach (var (parameter, argument) in ArgumentsOf(symbol))
        {
            var type = argument;
            if (
                !byName
                && symbol is IMethodSymbol
                && argument is ITypeParameterSymbol { TypeParameterKind: TypeParameterKind.Method } ofMethod
            )
            {
                type = (heir as IMethodSymbol)?.TypeParameters.ElementAtOrDefault(ofMethod.Ordinal) ?? argument;
            }

            var name = type.ToDisplayString(SymbolDisplayFormat.MinimallyQualifiedFormat);
            kept.Remove(parameter.Name);
            filled.Remove(parameter.Name);
            (type is ITypeParameterSymbol && scope.Contains(name) ? kept : filled).Add(parameter.Name, name);
        }

        Rename(content, "typeparam", "typeparamref", kept, filled);
    }

    private static void Rename(
        XElement content,
        string tag,
        string reference,
        Dictionary<string, string> kept,
        Dictionary<string, string> filled
    )
    {
        foreach (
            var element in content.Descendants().Where(item => item.Name == tag || item.Name == reference).ToList()
        )
        {
            var name = (string?)element.Attribute("name") ?? "";
            if (kept.TryGetValue(name, out var own))
            {
                element.SetAttributeValue("name", own);
            }
            else if (element.Name == tag)
            {
                element.Remove();
            }
            else
            {
                element.ReplaceWith(new XElement("c", filled.GetValueOrDefault(name, name)));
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
