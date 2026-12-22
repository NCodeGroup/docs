// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;

namespace NCode.Docs.Extractor;

/// <summary>
/// Writes each declaration as C# writes it, with nullability, constraints, default values and attributes: a line for
/// each attribute, the declaration, then an indented line for each constraint, as brand draws them. What the reader
/// of the reference can't see, such as a private setter, an internal attribute or an attribute that is compiled only
/// for an analyzer, is left out.
/// </summary>
internal sealed class Declarations(Compilation compilation)
{
    private static readonly SymbolDisplayFormat TypeFormat = new(
        globalNamespaceStyle: SymbolDisplayGlobalNamespaceStyle.Omitted,
        typeQualificationStyle: SymbolDisplayTypeQualificationStyle.NameAndContainingTypes,
        genericsOptions: SymbolDisplayGenericsOptions.IncludeTypeParameters,
        miscellaneousOptions: SymbolDisplayMiscellaneousOptions.UseSpecialTypes
            | SymbolDisplayMiscellaneousOptions.EscapeKeywordIdentifiers
            | SymbolDisplayMiscellaneousOptions.AllowDefaultLiteral
            | SymbolDisplayMiscellaneousOptions.IncludeNullableReferenceTypeModifier
    );

    // A default value or constant of an enum is written with the enum's name.
    private static readonly SymbolDisplayFormat ParameterFormat = TypeFormat
        .WithMemberOptions(SymbolDisplayMemberOptions.IncludeContainingType)
        .WithParameterOptions(
            SymbolDisplayParameterOptions.IncludeModifiers
                | SymbolDisplayParameterOptions.IncludeType
                | SymbolDisplayParameterOptions.IncludeName
                | SymbolDisplayParameterOptions.IncludeDefaultValue
        );

    private static readonly SymbolDisplayFormat ConstantFormat = TypeFormat.WithMemberOptions(
        SymbolDisplayMemberOptions.IncludeContainingType | SymbolDisplayMemberOptions.IncludeConstantValue
    );

    // Without parameters and accessors, which are written with their attributes and without what is private.
    private static readonly SymbolDisplayFormat MemberFormat = TypeFormat
        .WithMemberOptions(
            SymbolDisplayMemberOptions.IncludeAccessibility
                | SymbolDisplayMemberOptions.IncludeModifiers
                | SymbolDisplayMemberOptions.IncludeType
                | SymbolDisplayMemberOptions.IncludeRef
        )
        .WithKindOptions(SymbolDisplayKindOptions.IncludeMemberKeyword);

    private static readonly SymbolDisplayFormat EnumMemberFormat = TypeFormat.WithMemberOptions(
        SymbolDisplayMemberOptions.IncludeConstantValue
    );

    private static readonly SymbolDisplayFormat ConstraintFormat = TypeFormat.WithGenericsOptions(
        SymbolDisplayGenericsOptions.IncludeTypeParameters | SymbolDisplayGenericsOptions.IncludeTypeConstraints
    );

    /// <summary>A type as a declaration names it.</summary>
    public static IReadOnlyList<Part> Type(ITypeSymbol type, RefKind refKind = RefKind.None)
    {
        var line = new Line();
        switch (refKind)
        {
            case RefKind.Ref:
                line.Keyword("ref ");
                break;
            case RefKind.RefReadOnly:
                line.Keyword("ref readonly ");
                break;
        }

        return line.Symbols(type.ToDisplayParts(TypeFormat)).Parts;
    }

    /// <summary>The words a parameter's declaration puts before its type, or null.</summary>
    public static string? ModifierOf(IParameterSymbol parameter)
    {
        // The parameter's display puts them first, so they end where its type's display starts.
        var type = parameter.Type.ToDisplayString(TypeFormat);
        var words = parameter.ToDisplayString(ParameterFormat);
        words =
            $"{(IsReceiver(parameter) ? "this " : "")}{words[..words.IndexOf(type, StringComparison.Ordinal)]}".Trim();
        return words.Length > 0 ? words : null;
    }

    public IReadOnlyList<IReadOnlyList<Part>> Of(INamedTypeSymbol type, IReadOnlyList<ITypeSymbol> bases)
    {
        var line = new Line().Keyword($"{SyntaxFacts.GetText(type.DeclaredAccessibility)} ");
        if (type is { DelegateInvokeMethod: { } invoke, TypeKind: TypeKind.Delegate })
        {
            line.Keyword("delegate ").Add(Type(invoke.ReturnType, invoke.RefKind)).Text(" ");
            TypeParameters(line.Name(type.Name, null), type.TypeParameters);
            Parameters(line, "(", invoke.Parameters, ")");
            return [.. AttributesOf(type), .. AttributesOf(invoke, ofReturn: true), .. Ended(line, Constraints(type))];
        }

        TypeParameters(line.Keyword(ModifiersOf(type)).Name(type.Name, null), type.TypeParameters);
        if (PrimaryConstructorOf(type) is { } constructor)
        {
            Parameters(line, "(", constructor.Parameters, ")");
        }

        for (var index = 0; index < bases.Count; index++)
        {
            line.Text(index == 0 ? " : " : ", ").Add(Type(bases[index]));
        }

        return [.. AttributesOf(type), line.Parts, .. Constraints(type)];
    }

    /// <summary>An extension block on one line, constraints included, as brand names it.</summary>
    public IReadOnlyList<IReadOnlyList<Part>> OfExtension(INamedTypeSymbol block, IParameterSymbol receiver)
    {
        var line = new Line().Keyword("extension");
        TypeParameters(line, block.TypeParameters);
        Parameters(line, "(", [receiver], ")");
        foreach (var constraint in Constraints(block))
        {
            line.Text(" ")
                .Add([
                    new Part(constraint[0].Kind, constraint[0].Text.TrimStart(), constraint[0].Id),
                    .. constraint.Skip(1),
                ]);
        }

        return [line.Parts];
    }

    public IReadOnlyList<IReadOnlyList<Part>> Of(ISymbol member)
    {
        // A method's type parameters come after its name, and are written with their attributes.
        var display = member.ToDisplayParts(MemberFormat);
        var name = display.LastIndexOf(display.LastOrDefault(part => part.Kind == SymbolDisplayPartKind.MethodName));
        var line = new Line().Keyword(InterfaceModifiersOf(member));
        line.Symbols(name < 0 ? display : display.Take(name + 1));
        switch (member)
        {
            case IMethodSymbol method:
                TypeParameters(line, method.TypeParameters);
                Parameters(line, "(", method.Parameters, ")");
                return
                [
                    .. AttributesOf(method),
                    .. AttributesOf(method, ofReturn: true),
                    .. Ended(line, Constraints(method)),
                ];
            case IPropertySymbol property:
                Accessors(line, property);
                break;
            case IFieldSymbol { HasConstantValue: true } constant:
                var isEnum = constant.ContainingType.TypeKind == TypeKind.Enum;
                var value = constant
                    .ToDisplayParts(isEnum ? EnumMemberFormat : ConstantFormat)
                    .SkipWhile(part => part.ToString() != "=");
                line.Text(" ").Symbols(value).Text(isEnum ? "" : ";");
                break;
            default:
                line.Text(";");
                break;
        }

        return [.. AttributesOf(member), line.Parts];
    }

    /// <summary>
    /// The modifiers of an interface's member, which the compiler's display leaves out: every one but those an instance
    /// member has when it is written without any.
    /// </summary>
    private static string InterfaceModifiersOf(ISymbol member)
    {
        if (member.ContainingType.TypeKind != TypeKind.Interface || member is IFieldSymbol)
        {
            return "";
        }

        var access =
            member.DeclaredAccessibility == Accessibility.Public
                ? ""
                : $"{SyntaxFacts.GetText(member.DeclaredAccessibility)} ";
        return access
            + member switch
            {
                { IsStatic: true, IsAbstract: true } => "static abstract ",
                { IsStatic: true, IsVirtual: true } => "static virtual ",
                { IsStatic: true } => "static ",
                { IsAbstract: false, IsVirtual: false } => "sealed ",
                _ => "",
            };
    }

    private static string ModifiersOf(INamedTypeSymbol type) =>
        type.TypeKind switch
        {
            TypeKind.Interface => "interface ",
            TypeKind.Enum => "enum ",
            TypeKind.Struct => (type.IsReadOnly ? "readonly " : "")
                + (type.IsRefLikeType ? "ref " : "")
                + (type.IsRecord ? "record struct " : "struct "),
            _ => (
                type.IsStatic ? "static "
                : type.IsAbstract ? "abstract "
                : type.IsSealed ? "sealed "
                : ""
            ) + (type.IsRecord ? "record " : "class "),
        };

    /// <summary>The constructor a type's own declaration holds, when the reader can call it.</summary>
    private static IMethodSymbol? PrimaryConstructorOf(INamedTypeSymbol type) =>
        type.InstanceConstructors.FirstOrDefault(constructor =>
            ApiReader.IsVisible(constructor)
            && constructor.DeclaringSyntaxReferences.Any(reference => reference.GetSyntax() is TypeDeclarationSyntax)
        );

    private static bool IsReceiver(IParameterSymbol parameter) =>
        parameter is { Ordinal: 0, ContainingSymbol: IMethodSymbol { IsExtensionMethod: true } };

    private void Parameters(Line line, string open, IReadOnlyList<IParameterSymbol> parameters, string close)
    {
        line.Text(open);
        for (var index = 0; index < parameters.Count; index++)
        {
            line.Text(index > 0 ? ", " : "").Inline(AttributesOf(parameters[index]));
            line.Keyword(IsReceiver(parameters[index]) ? "this " : "");
            line.Symbols(parameters[index].ToDisplayParts(ParameterFormat));
        }

        line.Text(close);
    }

    private void TypeParameters(Line line, IReadOnlyList<ITypeParameterSymbol> parameters)
    {
        for (var index = 0; index < parameters.Count; index++)
        {
            line.Text(index > 0 ? ", " : "<").Inline(AttributesOf(parameters[index]));
            line.Keyword(
                parameters[index].Variance switch
                {
                    VarianceKind.In => "in ",
                    VarianceKind.Out => "out ",
                    _ => "",
                }
            );
            line.Name(parameters[index].Name, null);
        }

        line.Text(parameters.Count > 0 ? ">" : "");
    }

    private void Accessors(Line line, IPropertySymbol property)
    {
        if (property.IsIndexer)
        {
            Parameters(line, "[", property.Parameters, "]");
        }

        line.Text(" { ");
        foreach (var accessor in new[] { property.GetMethod, property.SetMethod }.OfType<IMethodSymbol>())
        {
            if (!ApiReader.IsVisible(accessor))
            {
                continue;
            }

            if (accessor.DeclaredAccessibility != property.DeclaredAccessibility)
            {
                line.Keyword($"{SyntaxFacts.GetText(accessor.DeclaredAccessibility)} ");
            }

            line.Keyword(
                accessor.IsInitOnly ? "init"
                : accessor.MethodKind == MethodKind.PropertyGet ? "get"
                : "set"
            );
            line.Text("; ");
        }

        line.Text("}");
    }

    /// <summary>The constraints of a generic symbol, an indented line for each type parameter that has one.</summary>
    private static List<IReadOnlyList<Part>> Constraints(ISymbol symbol)
    {
        List<Line> lines = [];
        foreach (
            var part in symbol
                .ToDisplayParts(ConstraintFormat)
                .SkipWhile(part => part.Kind != SymbolDisplayPartKind.Keyword || part.ToString() != "where")
        )
        {
            if (part.Kind == SymbolDisplayPartKind.Keyword && part.ToString() == "where")
            {
                lines.Add(new Line().Text("    "));
            }

            lines[^1].Symbols([part]);
        }

        return [.. lines.Select(line => line.TrimEnd().Parts)];
    }

    /// <summary>A declaration without a body, which ends after its last constraint.</summary>
    private static List<IReadOnlyList<Part>> Ended(Line line, List<IReadOnlyList<Part>> constraints)
    {
        List<IReadOnlyList<Part>> lines = [line.Parts, .. constraints];
        lines[^1] = new Line().Add(lines[^1]).Text(";").Parts;
        return lines;
    }

    /// <summary>The attributes a reader sees, each as its author wrote it.</summary>
    private IEnumerable<IReadOnlyList<Part>> AttributesOf(ISymbol symbol, bool ofReturn = false)
    {
        var attributes =
            ofReturn && symbol is IMethodSymbol method ? method.GetReturnTypeAttributes() : symbol.GetAttributes();
        foreach (var attribute in attributes)
        {
            if (
                attribute.AttributeClass is not { } type
                || attribute.ApplicationSyntaxReference?.GetSyntax() is not AttributeSyntax syntax
                || !ApiReader.IsVisible(type)
                || IsLeftOut(type, syntax.SyntaxTree)
            )
            {
                continue;
            }

            var line = new Line().Text("[");
            if (ofReturn)
            {
                line.Keyword("return").Text(": ");
            }

            const string suffix = "Attribute";
            var name = type.Name.EndsWith(suffix, StringComparison.Ordinal) ? type.Name[..^suffix.Length] : type.Name;
            line.Name(name, type.GetDocumentationCommentId());
            if (syntax.ArgumentList is { } arguments)
            {
                Expression(line, arguments.NormalizeWhitespace(), arguments);
            }

            yield return line.Text("]").Parts;
        }
    }

    /// <summary>
    /// Whether the compiler leaves the attribute out, as it does one conditional on an undefined symbol.
    /// </summary>
    private static bool IsLeftOut(INamedTypeSymbol type, SyntaxTree tree)
    {
        var conditions = type.GetAttributes()
            .Where(attribute =>
                attribute.AttributeClass?.ToDisplayString() == "System.Diagnostics.ConditionalAttribute"
            )
            .Select(attribute => attribute.ConstructorArguments[0].Value as string)
            .ToList();
        var defined = ((CSharpParseOptions)tree.Options).PreprocessorSymbolNames.ToList();
        return conditions.Count > 0 && !conditions.Exists(condition => defined.Contains(condition ?? ""));
    }

    /// <summary>Writes an expression's tokens, spaced by <paramref name="spaced"/>, with the types it names.</summary>
    private void Expression(Line line, SyntaxNode spaced, SyntaxNode source)
    {
        var model = compilation.GetSemanticModel(source.SyntaxTree);
        foreach (var (token, original) in spaced.DescendantTokens().Zip(source.DescendantTokens()))
        {
            var text = token.Text;
            if (token.IsKeyword())
            {
                line.Keyword(text);
            }
            else if (
                token.Value is not null
                && !token.IsKind(SyntaxKind.IdentifierToken)
                && token.Parent is LiteralExpressionSyntax
            )
            {
                line.Literal(text);
            }
            else if (
                original.Parent is SimpleNameSyntax name
                && model.GetSymbolInfo(name).Symbol is INamedTypeSymbol type
            )
            {
                line.Name(text, type.OriginalDefinition.GetDocumentationCommentId());
            }
            else
            {
                line.Text(text);
            }

            line.Text(token.TrailingTrivia.ToString());
        }
    }

    /// <summary>A line of parts; neighbours of one kind that name no type are one part.</summary>
    private sealed class Line
    {
        private readonly List<Part> parts = [];

        public IReadOnlyList<Part> Parts => parts;

        public Line Keyword(string text)
        {
            // A keyword's space is text, so the parts say what a renderer colours.
            Append("keyword", text.TrimEnd(' '), null);
            return Text(text[text.TrimEnd(' ').Length..]);
        }

        public Line Name(string text, string? id) => Append("name", text, id);

        public Line Literal(string text) => Append("literal", text, null);

        public Line Text(string text) => Append("text", text, null);

        public Line Add(IEnumerable<Part> more)
        {
            foreach (var part in more)
            {
                Append(part.Kind, part.Text, part.Id);
            }

            return this;
        }

        public Line Inline(IEnumerable<IReadOnlyList<Part>> attributes)
        {
            foreach (var attribute in attributes)
            {
                Add(attribute).Text(" ");
            }

            return this;
        }

        public Line TrimEnd()
        {
            if (parts is [.., { Kind: "text" } last])
            {
                parts.RemoveAt(parts.Count - 1);
                Text(last.Text.TrimEnd());
            }

            return this;
        }

        public Line Symbols(IEnumerable<SymbolDisplayPart> display)
        {
            foreach (var part in display)
            {
                var text = part.ToString();
                switch (part.Kind)
                {
                    case SymbolDisplayPartKind.Keyword:
                        Append("keyword", text, null);
                        break;
                    case SymbolDisplayPartKind.NumericLiteral or SymbolDisplayPartKind.StringLiteral:
                        Literal(text);
                        break;
                    case SymbolDisplayPartKind.Punctuation
                    or SymbolDisplayPartKind.Operator
                    or SymbolDisplayPartKind.Space
                    or SymbolDisplayPartKind.LineBreak
                    or SymbolDisplayPartKind.ParameterName:
                        Text(text);
                        break;
                    default:
                        Name(text, (part.Symbol as INamedTypeSymbol)?.OriginalDefinition.GetDocumentationCommentId());
                        break;
                }
            }

            return this;
        }

        private Line Append(string kind, string text, string? id)
        {
            if (text.Length == 0)
            {
                return this;
            }

            if (id is null && parts is [.., { Id: null } last] && last.Kind == kind)
            {
                parts[^1] = last with { Text = last.Text + text };
            }
            else
            {
                parts.Add(new Part(kind, text, id));
            }

            return this;
        }
    }
}
