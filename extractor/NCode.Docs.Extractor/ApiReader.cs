// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

using System.Globalization;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using static NCode.Docs.Extractor.Lists;

namespace NCode.Docs.Extractor;

/// <summary>
/// Reads what a package lets its reader see: its public types and their public members, and the protected ones a
/// reader's own class can use. What the compiler adds, such as a record's equality, is left out, because nobody
/// wrote it or documented it.
/// </summary>
internal sealed class ApiReader(Compilation compilation, Problems problems, References references)
{
    private readonly Declarations declarations = new(compilation);

    /// <summary>Reads the comment of each declaration, and keeps what it names to resolve.</summary>
    private readonly DocumentationReader reader = new(problems, compilation, references);

    /// <summary>Whether a reader of the package can use a symbol.</summary>
    public static bool IsVisible(ISymbol symbol) =>
        symbol.DeclaredAccessibility switch
        {
            Accessibility.Public => true,
            Accessibility.Protected or Accessibility.ProtectedOrInternal => symbol.ContainingType
                is { IsSealed: false },
            // An extension block has no accessibility of its own.
            _ => symbol is INamedTypeSymbol { IsExtension: true },
        } && (symbol.ContainingType is null || IsVisible(symbol.ContainingType));

    /// <summary>The types a compilation declares that a reader can use, nested ones included.</summary>
    public static IEnumerable<INamedTypeSymbol> TypesOf(Compilation compilation)
    {
        return Of(compilation.Assembly.GlobalNamespace);

        static IEnumerable<INamedTypeSymbol> Of(INamespaceOrTypeSymbol container) =>
            container
                .GetMembers()
                .OfType<INamespaceOrTypeSymbol>()
                .Where(member => member is not INamedTypeSymbol type || (!type.IsExtension && IsVisible(type)))
                .SelectMany(member => member is INamedTypeSymbol type ? Of(type).Prepend(type) : Of(member));
    }

    public IReadOnlyList<Namespace> Read() =>
        [
            .. TypesOf(compilation)
                .GroupBy(type =>
                    type.ContainingNamespace.IsGlobalNamespace ? "" : type.ContainingNamespace.ToDisplayString()
                )
                .OrderBy(group => group.Key, StringComparer.Ordinal)
                .Select(group => new Namespace(
                    group.Key,
                    [.. group.Select(ReadType).OrderBy(type => type.Id[2..], StringComparer.Ordinal)]
                )),
        ];

    /// <summary>
    /// Reads a type with its members. The tags no entry took are reported last, because a primary constructor and a
    /// record's properties take theirs from the type's comment.
    /// </summary>
    private TypeEntry ReadType(INamedTypeSymbol type)
    {
        var nodes = NodesOf(type);
        var comment = reader.Read(type, nodes);
        var bases = BasesOf(nodes);
        var typeParameters = TypeParametersOf(type.TypeParameters, comment);
        var invoke = type.TypeKind == TypeKind.Delegate ? type.DelegateInvokeMethod : null;
        var members = MembersOf(type, comment);
        var entry = new TypeEntry
        {
            Id = IdOf(type),
            Name = type.Name,
            ContainingType = type.ContainingType is { } container ? IdOf(container) : null,
            Kind = KindOf(type),
            Static = type.IsStatic ? true : null,
            Declaration = declarations.Of(type, bases),
            Obsolete = ObsoleteOf(type),
            Experimental = ExperimentalOf(type),
            TypeParameters = typeParameters,
            Parameters = invoke is null ? null : ParametersOf(invoke.Parameters, comment),
            Returns = invoke is null ? null : ReturnsOf(invoke, comment),
            BaseType = bases
                .Where(item => item.TypeKind == TypeKind.Class)
                .Select(item => Declarations.Type(item))
                .FirstOrDefault(),
            Interfaces = OrNull([
                .. bases.Where(item => item.TypeKind == TypeKind.Interface).Select(item => Declarations.Type(item)),
            ]),
            Documentation = Documented(type, nodes, comment),
            Source = SourceOf(type, nodes),
            Members = OrNull(members),
            Extensions = OrNull([
                .. InSourceOrder(type.GetTypeMembers().Where(block => block.IsExtension))
                    .Select(ReadExtension)
                    .OfType<ExtensionBlock>(),
            ]),
        };
        ReportNotTaken(comment);
        return entry;
    }

    /// <summary>Reads an extension block, or null for one with no receiver or no member a reader can use.</summary>
    private ExtensionBlock? ReadExtension(INamedTypeSymbol block)
    {
        var members = MembersOf(block, null);
        if (block.ExtensionParameter is not { } receiver || members.Count == 0)
        {
            return null;
        }

        var nodes = NodesOf(block);
        var comment = reader.Read(block, nodes);
        var id = IdOf(block);
        references.AddReceiver(receiver.Type, id);
        var entry = new ExtensionBlock
        {
            Id = id,
            Declaration = declarations.OfExtension(block, receiver),
            TypeParameters = TypeParametersOf(block.TypeParameters, comment),
            Receiver = ParameterOf(receiver, comment),
            Documentation =
                comment?.Documentation is { } documentation && documentation != new Documentation()
                    ? documentation
                    : null,
            Source = SourceOf(block, nodes),
            Members = members,
        };
        ReportNotTaken(comment);
        return entry;
    }

    private List<Member> MembersOf(INamedTypeSymbol type, DocumentationComment? typeComment) =>
        type.TypeKind == TypeKind.Delegate
            ? []
            :
            [
                .. InSourceOrder(
                        type.GetMembers()
                            .Where(member => IsMember(member) && !member.IsImplicitlyDeclared && IsVisible(member))
                    )
                    .Select(member => ReadMember(member, typeComment)),
            ];

    private static bool IsMember(ISymbol member) =>
        member switch
        {
            IMethodSymbol method => method.MethodKind
                is MethodKind.Ordinary
                    or MethodKind.Constructor
                    or MethodKind.UserDefinedOperator
                    or MethodKind.Conversion,
            IFieldSymbol or IPropertySymbol or IEventSymbol => true,
            _ => false,
        };

    /// <summary>
    /// Reads a member, with the type's comment for one that the type's own declaration holds, such as a primary
    /// constructor.
    /// </summary>
    private Member ReadMember(ISymbol member, DocumentationComment? typeComment)
    {
        var nodes = NodesOf(member);
        // What a type's own declaration holds has no comment of its own: its constructor takes the type's summary and
        // <param> tags, and a record's property the <param> tag of its name.
        var ofType = nodes[0] is TypeDeclarationSyntax or ParameterSyntax ? typeComment : null;
        var comment = ofType ?? reader.Read(member, nodes);
        var documentation = member switch
        {
            _ when ofType is null => null,
            IPropertySymbol => new Documentation { Summary = ofType.Take("param", member.Name) },
            _ => new Documentation { Summary = ofType.Documentation.Summary },
        };
        var method = member as IMethodSymbol;
        var parameters = method?.Parameters ?? (member as IPropertySymbol)?.Parameters ?? [];
        var entry = new Member
        {
            Id = IdOf(member),
            Name = NameOf(member),
            Kind = KindOf(member),
            Static = member.IsStatic && member.ContainingType.TypeKind != TypeKind.Enum ? true : null,
            Declaration = declarations.Of(member),
            Constant = member is IFieldSymbol { HasConstantValue: true } constant
                ? ConstantOf(constant.ConstantValue)
                : null,
            Obsolete = ObsoleteOf(member),
            Experimental = ExperimentalOf(member),
            TypeParameters = TypeParametersOf(method?.TypeParameters ?? [], comment),
            Parameters = ParametersOf(parameters, comment),
            Value = ValueOf(member, comment),
            Returns = method is null || method.MethodKind == MethodKind.Constructor ? null : ReturnsOf(method, comment),
            Documentation = Documented(member, nodes, comment, documentation),
            Source = SourceOf(member, nodes),
        };
        if (ofType is null)
        {
            ReportNotTaken(comment);
        }

        return entry;
    }

    /// <summary>
    /// The documentation an entry shows: the one given, or else what the comment says. It reports a declaration without
    /// a summary, unless the comment's <c>inheritdoc</c> tag takes nothing, which has a problem of its own.
    /// </summary>
    private Documentation Documented(
        ISymbol symbol,
        List<SyntaxNode> nodes,
        DocumentationComment? comment,
        Documentation? documentation = null
    )
    {
        documentation ??= comment?.Documentation ?? new Documentation();
        if (documentation.Summary is null && nodes.Count > 0 && comment is not { InheritsNothing: true })
        {
            // A record's property takes it from the <param> tag of its name.
            var missing = nodes[0] is ParameterSyntax ? $"<param name=\"{symbol.Name}\">" : "<summary>";
            problems.Add(
                symbol.Locations.First(location => location.IsInSource),
                $"{(symbol is INamedTypeSymbol ? "the public type" : "the public member")} '{References.NameOf(symbol)}' has no {missing}"
            );
        }

        return documentation;
    }

    private void ReportNotTaken(DocumentationComment? comment)
    {
        foreach (var (location, tag) in comment?.NotTaken() ?? [])
        {
            problems.Add(location, $"{tag} describes nothing this declaration has");
        }
    }

    private static Parameter ParameterOf(IParameterSymbol parameter, DocumentationComment? comment) =>
        new(
            parameter.Name.Length > 0 ? parameter.Name : null,
            Declarations.ModifierOf(parameter),
            Declarations.Type(parameter.Type),
            parameter.Name.Length > 0 ? comment?.Take("param", parameter.Name) : null
        );

    private static List<Parameter>? ParametersOf(
        IReadOnlyList<IParameterSymbol> parameters,
        DocumentationComment? comment
    ) => parameters.Count > 0 ? [.. parameters.Select(parameter => ParameterOf(parameter, comment))] : null;

    private static List<TypeParameter>? TypeParametersOf(
        IReadOnlyList<ITypeParameterSymbol> parameters,
        DocumentationComment? comment
    ) =>
        parameters.Count > 0
            ?
            [
                .. parameters.Select(parameter => new TypeParameter(
                    parameter.Name,
                    comment?.Take("typeparam", parameter.Name)
                )),
            ]
            : null;

    private static Result? ReturnsOf(IMethodSymbol method, DocumentationComment? comment) =>
        method.ReturnsVoid
            ? null
            : new Result(Declarations.Type(method.ReturnType, method.RefKind), comment?.Take("returns"));

    private static Result? ValueOf(ISymbol member, DocumentationComment? comment) =>
        member switch
        {
            IPropertySymbol property => new Result(
                Declarations.Type(property.Type, property.RefKind),
                comment?.Take("value")
            ),
            IFieldSymbol { ContainingType.TypeKind: not TypeKind.Enum } field => new Result(
                Declarations.Type(field.Type, field.RefKind),
                comment?.Take("value")
            ),
            IEventSymbol raised => new Result(Declarations.Type(raised.Type), null),
            _ => null,
        };

    /// <summary>The visible base class and interfaces, in the order the declarations list them.</summary>
    private List<ITypeSymbol> BasesOf(List<SyntaxNode> nodes) =>
        [
            .. nodes
                .OfType<BaseTypeDeclarationSyntax>()
                .SelectMany(node => node.BaseList?.Types ?? default)
                .Select(item => compilation.GetSemanticModel(item.SyntaxTree).GetTypeInfo(item.Type).Type)
                .OfType<ITypeSymbol>()
                .Where(type => type is not INamedTypeSymbol named || IsVisible(named))
                .Distinct<ITypeSymbol>(SymbolEqualityComparer.IncludeNullability)
                .OrderBy(type => type.TypeKind == TypeKind.Interface),
        ];

    private static string KindOf(INamedTypeSymbol type) =>
        type.TypeKind switch
        {
            TypeKind.Interface => "interface",
            TypeKind.Enum => "enum",
            TypeKind.Delegate => "delegate",
            TypeKind.Struct => type.IsRecord ? "record struct" : "struct",
            _ => type.IsRecord ? "record" : "class",
        };

    private static string KindOf(ISymbol member) =>
        member switch
        {
            IMethodSymbol { MethodKind: MethodKind.Constructor } => "constructor",
            IMethodSymbol { MethodKind: MethodKind.Ordinary } => "method",
            IMethodSymbol => "operator",
            IPropertySymbol { IsIndexer: true } => "indexer",
            IPropertySymbol => "property",
            IEventSymbol => "event",
            IFieldSymbol { ContainingType.TypeKind: TypeKind.Enum } => "enumMember",
            _ => "field",
        };

    /// <summary>The name a reference shows, as C# writes it where the member has none.</summary>
    private static string NameOf(ISymbol member) =>
        member switch
        {
            IMethodSymbol { MethodKind: MethodKind.Constructor } => member.ContainingType.Name,
            IMethodSymbol { MethodKind: not MethodKind.Ordinary } => member.ToDisplayString(
                References.NameFormat.WithMemberOptions(SymbolDisplayMemberOptions.None)
            ),
            IPropertySymbol { IsIndexer: true } => "this",
            _ => member.Name,
        };

    /// <summary>
    /// A constant's value as text: a number, a character or a string without quotes, or a word of C#.
    /// </summary>
    private static string ConstantOf(object? value) =>
        value switch
        {
            null => "null",
            bool truth => truth ? "true" : "false",
            _ => Convert.ToString(value, CultureInfo.InvariantCulture) ?? "",
        };

    private static Obsolete? ObsoleteOf(ISymbol symbol) =>
        AttributeOf(symbol, "System.ObsoleteAttribute") is { } attribute
            ? new Obsolete(
                attribute.ConstructorArguments.ElementAtOrDefault(0).Value as string,
                attribute.ConstructorArguments.Length > 1 && attribute.ConstructorArguments[1].Value is true
                    ? true
                    : null
            )
            : null;

    private static Experimental? ExperimentalOf(ISymbol symbol) =>
        AttributeOf(symbol, "System.Diagnostics.CodeAnalysis.ExperimentalAttribute") is { } attribute
            ? new Experimental(
                attribute.ConstructorArguments[0].Value as string ?? "",
                attribute.NamedArguments.FirstOrDefault(argument => argument.Key == "Message").Value.Value as string
            )
            : null;

    private static AttributeData? AttributeOf(ISymbol symbol, string name) =>
        symbol.GetAttributes().FirstOrDefault(attribute => attribute.AttributeClass?.ToDisplayString() == name);

    /// <summary>
    /// The documentation ID that names a symbol in the model. Each type, extension block and member has one, so a
    /// symbol without one is a bug here, never the author's.
    /// </summary>
    private static string IdOf(ISymbol symbol) =>
        symbol.GetDocumentationCommentId()
        ?? throw new InvalidOperationException($"{References.NameOf(symbol)} has no documentation ID.");

    /// <summary>
    /// The declarations of a symbol in the repository, with the one that carries the comment first. Those a source
    /// generator writes are in no file, so a reader can't open them.
    /// </summary>
    private List<SyntaxNode> NodesOf(ISymbol symbol)
    {
        var references = symbol.DeclaringSyntaxReferences.AsEnumerable();
        if (symbol is IMethodSymbol { PartialImplementationPart: { } method })
        {
            references = references.Concat(method.DeclaringSyntaxReferences);
        }
        else if (symbol is IPropertySymbol { PartialImplementationPart: { } property })
        {
            references = references.Concat(property.DeclaringSyntaxReferences);
        }

        return
        [
            .. references
                .Select(reference => Whole(reference.GetSyntax()))
                .Distinct()
                .OrderByDescending(node =>
                    problems.IsInside(node.SyntaxTree.FilePath) && File.Exists(node.SyntaxTree.FilePath)
                )
                .ThenByDescending(node =>
                    node.GetLeadingTrivia().Any(trivia => trivia.GetStructure() is DocumentationCommentTriviaSyntax)
                )
                .ThenBy(node => node.SyntaxTree.FilePath, StringComparer.Ordinal)
                .ThenBy(node => node.SpanStart),
        ];

        // A field's or event's symbol names one variable of the declaration that holds its comment.
        static SyntaxNode Whole(SyntaxNode node) =>
            node is VariableDeclaratorSyntax ? node.FirstAncestorOrSelf<BaseFieldDeclarationSyntax>() ?? node : node;
    }

    /// <summary>
    /// The lines of the declaration an entry links to, which for a primary constructor end with its parameters. It
    /// reports a symbol that no file of the repository declares.
    /// </summary>
    private Source SourceOf(ISymbol symbol, List<SyntaxNode> nodes)
    {
        var node = nodes[0];
        var path = node.SyntaxTree.FilePath;
        if (!problems.IsInside(path) || !File.Exists(path))
        {
            problems.Add(
                path,
                $"'{References.NameOf(symbol)}' is public, and no file of the repository declares it, so its reference has no source to link"
            );
        }

        var span = node.GetLocation().GetLineSpan();
        var last =
            node is TypeDeclarationSyntax { ParameterList: { } list } && symbol is IMethodSymbol
                ? list.GetLocation().GetLineSpan()
                : span;
        return new Source(problems.PathOf(path), span.StartLinePosition.Line + 1, last.EndLinePosition.Line + 1);
    }

    /// <summary>
    /// Symbols by file, then by place in it, so a model doesn't depend on the order files are compiled in.
    /// </summary>
    private IEnumerable<T> InSourceOrder<T>(IEnumerable<T> symbols)
        where T : ISymbol =>
        symbols
            .Select(symbol => (symbol, node: NodesOf(symbol)[0]))
            .OrderBy(item => problems.PathOf(item.node.SyntaxTree.FilePath), StringComparer.Ordinal)
            .ThenBy(item => item.node.SpanStart)
            .Select(item => item.symbol);
}
