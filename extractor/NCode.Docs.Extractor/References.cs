// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

using Microsoft.CodeAnalysis;
using static NCode.Docs.Extractor.Lists;

namespace NCode.Docs.Extractor;

/// <summary>
/// Resolves what a model names once every package is read, because a package can name an entry of one read after it:
/// each target is an entry of the model or has a page on learn.microsoft.com (ADR-1043, ADR-1047), and each type lists
/// the extension blocks whose receiver it is.
/// </summary>
internal sealed class References
{
    /// <summary>
    /// How a text writes a symbol: with the types and the modifiers of its parameters, which tell its overloads apart.
    /// </summary>
    public static readonly SymbolDisplayFormat NameFormat =
        SymbolDisplayFormat.CSharpShortErrorMessageFormat.WithParameterOptions(
            SymbolDisplayParameterOptions.IncludeType | SymbolDisplayParameterOptions.IncludeModifiers
        );

    /// <summary>Each target to resolve, with what hears of a problem with it.</summary>
    private List<(Target Target, Action<string> Report)> Targets { get; } = [];

    /// <summary>The ID of each extension block with that of its receiver's type.</summary>
    private List<(string Receiver, string Block)> Receivers { get; } = [];

    /// <summary>A symbol as text names it, such as <c>Vault.Rent(int, out Span&lt;byte&gt;)</c>.</summary>
    public static string NameOf(ISymbol symbol) =>
        symbol is INamespaceSymbol ? symbol.ToDisplayString() : symbol.ToDisplayString(NameFormat);

    /// <summary>
    /// What a cref names. The static method the compiler makes from an extension member is that member, and has no
    /// entry of its own.
    /// </summary>
    public static Target TargetOf(ISymbol symbol)
    {
        var original = symbol.OriginalDefinition;
        var member = (original is IMethodSymbol { IsStatic: true } ? original.ContainingType.GetTypeMembers() : [])
            .Where(block => block.IsExtension)
            .SelectMany(block => block.GetMembers())
            .OfType<IMethodSymbol>()
            .FirstOrDefault(method =>
                SymbolEqualityComparer.Default.Equals(
                    method.AssociatedExtensionImplementation?.OriginalDefinition,
                    original
                )
            );
        return new Target((member ?? original).GetDocumentationCommentId() ?? "", NameOf(member ?? symbol));
    }

    /// <summary>Keeps a target to resolve; <paramref name="report"/> hears what is wrong with it.</summary>
    public void Add(Target target, Action<string> report) => Targets.Add((target, report));

    /// <summary>Keeps the receiver of an extension block, unless it is no type of its own, such as an array.</summary>
    public void AddReceiver(ITypeSymbol receiver, string block)
    {
        if (receiver.OriginalDefinition is INamedTypeSymbol type && type.GetDocumentationCommentId() is { } id)
        {
            Receivers.Add((id, block));
        }
    }

    /// <summary>The model of the packages, with each reference resolved.</summary>
    public ReferenceModel Resolve(IReadOnlyList<Package> packages)
    {
        var blocks = Receivers.Distinct().ToLookup(item => item.Receiver, item => item.Block);
        packages =
        [
            .. packages.Select(package =>
                package with
                {
                    Namespaces =
                    [
                        .. package.Namespaces.Select(item =>
                            item with
                            {
                                Types =
                                [
                                    .. item.Types.Select(type =>
                                        type with
                                        {
                                            ExtendedBy = OrNull([.. blocks[type.Id]]),
                                        }
                                    ),
                                ],
                            }
                        ),
                    ],
                }
            ),
        ];
        var types = packages.SelectMany(package => package.Namespaces).SelectMany(item => item.Types).ToList();
        var entries = packages
            .SelectMany(package => package.Namespaces)
            .Select(item => $"N:{item.Name}")
            .Concat(types.SelectMany(EntriesOf))
            .ToHashSet();
        foreach (var (target, report) in Targets)
        {
            if (!entries.Contains(target.Id) && DotnetPages.Of(target.Id) is null)
            {
                report(
                    $"'{target.Name}', which is neither in the reference nor in Microsoft's map of the .NET documentation"
                );
            }
        }

        // What a declaration names can be a type of another package, which has no page here or there.
        var links = Targets
            .Select(item => item.Target.Id)
            .Concat(types.SelectMany(PartsOf).Select(part => part.Id).OfType<string>())
            .Where(id => !entries.Contains(id))
            .Distinct()
            .Order(StringComparer.Ordinal)
            .Select(id => DotnetPages.Of(id) is { } href ? new PageLink(id, href) : null)
            .OfType<PageLink>()
            .ToList();
        return new ReferenceModel(ReferenceModel.CurrentVersion, packages, OrNull(links));
    }

    /// <summary>
    /// The ID of each entry a type adds to the model: its own, its members' and its extension blocks'. A target with
    /// one of them needs no page on learn.microsoft.com.
    /// </summary>
    private static IEnumerable<string> EntriesOf(TypeEntry type) =>
        [
            type.Id,
            .. (type.Members ?? []).Select(member => member.Id),
            .. (type.Extensions ?? []).SelectMany(block => block.Members.Select(member => member.Id).Prepend(block.Id)),
        ];

    /// <summary>
    /// The parts of every declaration in a type's entry, which name each type the entry does: one it names outside its
    /// declaration, such as a parameter's, is in the declaration too.
    /// </summary>
    private static IEnumerable<Part> PartsOf(TypeEntry type)
    {
        var members = (type.Members ?? []).Concat((type.Extensions ?? []).SelectMany(block => block.Members));
        var declarations = (type.Extensions ?? [])
            .Select(block => block.Declaration)
            .Concat(members.Select(member => member.Declaration))
            .Prepend(type.Declaration);
        return declarations.SelectMany(lines => lines).SelectMany(line => line);
    }
}
