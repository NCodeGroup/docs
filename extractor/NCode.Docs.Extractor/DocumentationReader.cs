// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using System.Xml.Linq;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.CodeAnalysis.CSharp.Syntax;
using static NCode.Docs.Extractor.Lists;

namespace NCode.Docs.Extractor;

/// <summary>
/// Reads the documentation comments of a declaration as structured content (ADR-1041), each reference resolved
/// (ADR-1048). It reads their syntax, not the XML the compiler makes from them, because the syntax knows the line of
/// each tag.
/// </summary>
internal sealed partial class DocumentationReader(Problems problems, Compilation compilation, References references)
{
    private const string KnownTags =
        "summary, remarks, example, param, typeparam, returns, value, exception, seealso and inheritdoc, "
        + "and in them para, code, list, c, see, paramref, typeparamref, a, b, strong, i, em and br";

    /// <summary>Finds what a comment's <c>inheritdoc</c> tag takes.</summary>
    private Inheritance Inheritance { get; } = new(compilation);

    /// <summary>The inheritdoc tag whose documentation this reads, which its problems name.</summary>
    private (Location At, string From)? Inherited { get; init; }

    /// <summary>
    /// Reads the comments of a declaration's parts, with what they inherit, or null when none has one.
    /// </summary>
    public DocumentationComment? Read(ISymbol symbol, IEnumerable<SyntaxNode> declarations)
    {
        var comments = declarations
            .Select(declaration =>
                declaration
                    .GetLeadingTrivia()
                    .Select(trivia => trivia.GetStructure())
                    .OfType<DocumentationCommentTriviaSyntax>()
                    .LastOrDefault()
            )
            .OfType<DocumentationCommentTriviaSyntax>()
            .ToList();
        if (comments.Count == 0)
        {
            return null;
        }

        var malformed = comments.SelectMany(comment => comment.SyntaxTree.GetDiagnostics(comment)).ToList();
        foreach (var diagnostic in malformed)
        {
            Report(
                diagnostic.Location,
                $"the documentation comment cannot be read: {diagnostic.GetMessage(CultureInfo.InvariantCulture)}"
            );
        }

        List<XmlNodeSyntax> nodes = malformed.Count > 0 ? [] : [.. comments.SelectMany(comment => comment.Content)];
        var read = ReadTags(nodes);
        var tags = nodes.Select(Tag.From).OfType<Tag>().Where(tag => tag.Name == "inheritdoc").ToList();
        if (tags is [var tag, ..] && !TryInherit(read, symbol, tag))
        {
            read.InheritNothing();
        }

        foreach (var second in tags.Skip(1))
        {
            Report(second.Location, "a second <inheritdoc>");
        }

        return read;
    }

    /// <summary>Adds to a comment what its inheritdoc tag takes, read as a comment of its own (ADR-1048).</summary>
    private bool TryInherit(DocumentationComment comment, ISymbol symbol, Tag tag)
    {
        ISymbol? named = null;
        if (tag["cref"] is not null && (named = SymbolOf(tag)) is null)
        {
            return false;
        }

        var result = Inheritance.Read(symbol, named, tag["path"], comment.Keys);
        if (result.Content is not { } content)
        {
            Report(tag.Location, $"<inheritdoc> {result.Problem}");
            return false;
        }

        // The tags are read as a comment is, so what the reference has no place for is told the same way.
        var lines = string.Concat(content.Nodes().Select(node => node.ToString(SaveOptions.DisableFormatting)))
            .ReplaceLineEndings("\n")
            .Split('\n');
        var tree = CSharpSyntaxTree.ParseText(
            $"/// {string.Join("\n/// ", lines)}\nclass C;",
            new CSharpParseOptions(LanguageVersion.Latest, DocumentationMode.Parse)
        );
        var nodes = tree.GetRoot()
            .DescendantNodes(descendIntoTrivia: true)
            .OfType<DocumentationCommentTriviaSyntax>()
            .SelectMany(trivia => trivia.Content);
        var reader = new DocumentationReader(problems, compilation, references)
        {
            Inherited = (tag.Location, result.From),
        };
        comment.Inherit(reader.ReadTags([.. nodes]));
        return true;
    }

    /// <summary>
    /// Adds a problem where the library's author can correct it: at its own place, or, in documentation the comment
    /// inherits, at the <c>inheritdoc</c> tag that takes it.
    /// </summary>
    private void Report(Location location, string message)
    {
        if (Inherited is var (at, from))
        {
            problems.Add(at, $"<inheritdoc> takes the documentation of '{from}', in which {message}");
        }
        else
        {
            problems.Add(location, message);
        }
    }

    /// <summary>The symbol a tag's cref names; when that is none, or several, it says so and gives null.</summary>
    private ISymbol? SymbolOf(Tag tag)
    {
        if (tag.Cref is not { } cref)
        {
            return DocumentationCommentId.GetFirstSymbolForDeclarationId(tag["cref"] ?? "", compilation)
                ?? NamesNothing();
        }

        var info = compilation.GetSemanticModel(cref.SyntaxTree).GetSymbolInfo(cref);
        if (info.Symbol is null && info.CandidateSymbols.Length > 1)
        {
            Report(
                tag.Location,
                $"<{tag.Name}> names '{tag["cref"]}', which is more than one member: write the parameters of the one it means"
            );
            return null;
        }

        return info.Symbol ?? info.CandidateSymbols.FirstOrDefault() ?? NamesNothing();

        ISymbol? NamesNothing()
        {
            Report(tag.Location, $"<{tag.Name}> names '{tag["cref"]}', which is nothing the project has");
            return null;
        }
    }

    /// <summary>What a tag's cref names, or null when that is nothing.</summary>
    private Target? TargetOf(Tag tag)
    {
        Target target;
        if (
            tag.Cref is null
            && tag["cref"] is [_, ':', _, ..] id
            && DocumentationCommentId.GetFirstSymbolForDeclarationId(id, compilation) is null
        )
        {
            // An ID can name an entry of a package this one doesn't reference.
            target = new Target(id, id[2..]);
        }
        else if (SymbolOf(tag) is { } symbol)
        {
            target = References.TargetOf(symbol);
        }
        else
        {
            return null;
        }

        references.Add(target, problem => Report(tag.Location, $"<{tag.Name}> names {problem}"));
        return target;
    }

    /// <summary>
    /// Reads the tags of a comment, without what its <c>inheritdoc</c> tag takes, which depends on the tags it has.
    /// </summary>
    private DocumentationComment ReadTags(IReadOnlyList<XmlNodeSyntax> nodes)
    {
        List<IReadOnlyList<Block>> examples = [];
        List<ExceptionEntry> exceptions = [];
        List<SeeAlso> seeAlso = [];
        List<(string Tag, string? Name, Location Location, IReadOnlyList<Block> Content)> parts = [];
        foreach (var node in nodes)
        {
            if (Tag.From(node) is not { } tag)
            {
                if (!string.IsNullOrWhiteSpace(TextOf(node)))
                {
                    Report(FirstTextOf(node), "text outside a tag: write it in <summary> or <remarks>");
                }

                continue;
            }

            switch (tag.Name)
            {
                case "summary" or "remarks" or "returns" or "value":
                    parts.Add((tag.Name, null, tag.Location, ReadBlocks(tag.Content)));
                    break;
                case "param" or "typeparam" when Required(tag, "name") is { } name:
                    parts.Add((tag.Name, name, tag.Location, ReadBlocks(tag.Content)));
                    break;
                case "example":
                    if (ReadBlocks(tag.Content) is { Count: > 0 } example)
                    {
                        examples.Add(example);
                    }

                    break;
                case "exception" when Required(tag, "cref") is not null:
                    if (TargetOf(tag) is { } thrown)
                    {
                        exceptions.Add(new ExceptionEntry(thrown, OrNull(ReadBlocks(tag.Content))));
                    }

                    break;
                case "seealso" when tag["cref"] is not null:
                    if (TargetOf(tag) is { } related)
                    {
                        seeAlso.Add(new SeeAlso(related, null, OrNull(ReadInlines(tag))));
                    }

                    break;
                case "seealso" when tag["href"] is { } href:
                    seeAlso.Add(new SeeAlso(null, href, OrNull(ReadInlines(tag))));
                    break;
                case "seealso":
                    Report(tag.Location, "<seealso> has neither a cref nor an href");
                    break;
                case "inheritdoc":
                    // Read takes what it inherits, once the comment's own tags are known.
                    break;
                case "param" or "typeparam" or "exception":
                    // Required has said what the tag lacks.
                    break;
                default:
                    Unknown(tag);
                    break;
            }
        }

        var comment = new DocumentationComment(
            new Documentation
            {
                Summary = OrNull(ContentOf("summary")),
                Remarks = OrNull(ContentOf("remarks")),
                Examples = OrNull(examples),
                Exceptions = OrNull(exceptions),
                SeeAlso = OrNull(seeAlso),
            }
        );
        foreach (var (tag, name, location, content) in parts)
        {
            if (!comment.TryAdd(tag, name, location, content))
            {
                Report(location, $"a second <{tag}{(name is null ? "" : $" name=\"{name}\"")}>");
            }
        }

        comment.Take("summary");
        comment.Take("remarks");
        return comment;

        IReadOnlyList<Block> ContentOf(string tag) =>
            parts.Where(part => part.Tag == tag).Select(part => part.Content).FirstOrDefault([]);
    }

    /// <summary>Reads content as blocks: each run of text and inline tags between two blocks is a paragraph.</summary>
    private List<Block> ReadBlocks(IEnumerable<XmlNodeSyntax> nodes)
    {
        List<Block> blocks = [];
        List<Inline> run = [];
        foreach (var node in nodes)
        {
            switch (Tag.From(node))
            {
                case { Name: "para" } tag:
                    EndRun();
                    blocks.AddRange(ReadBlocks(tag.Content));
                    break;
                case { Name: "code" } tag:
                    EndRun();
                    blocks.Add(ReadCode(tag));
                    break;
                case { Name: "list" } tag:
                    EndRun();
                    blocks.Add(ReadList(tag));
                    break;
                default:
                    run.AddRange(ReadInline(node));
                    break;
            }
        }

        EndRun();
        return blocks;

        void EndRun()
        {
            if (Trimmed(run) is { Count: > 0 } content)
            {
                blocks.Add(new Paragraph(content));
            }

            run = [];
        }
    }

    /// <summary>Reads a block of code, without the empty lines around it and the indentation its lines share.</summary>
    private CodeBlock ReadCode(Tag tag)
    {
        var lines = TextOf(tag.Content, Unknown).Split('\n').Select(line => line.TrimEnd()).ToList();
        while (lines.Count > 0 && lines[0].Length == 0)
        {
            lines.RemoveAt(0);
        }

        while (lines.Count > 0 && lines[^1].Length == 0)
        {
            lines.RemoveAt(lines.Count - 1);
        }

        if (lines.Count == 0)
        {
            Report(tag.Location, "<code> holds no code");
        }

        var indent = lines
            .Where(line => line.Length > 0)
            .Select(line => line.Length - line.TrimStart().Length)
            .DefaultIfEmpty()
            .Min();
        return new CodeBlock(
            tag["language"] ?? tag["lang"],
            string.Join('\n', lines.Select(line => line.Length > 0 ? line[indent..] : line))
        );
    }

    /// <summary>Reads a list, or a table, which is a list of that type.</summary>
    private DocumentationList ReadList(Tag tag)
    {
        var style = tag["type"] ?? "bullet";
        if (style is not ("bullet" or "number" or "table"))
        {
            Report(tag.Location, $"<list type=\"{style}\">: a list's type is bullet, number or table");
        }

        ListItem? header = null;
        List<ListItem> items = [];
        foreach (var child in ChildTags(tag))
        {
            switch (child.Name)
            {
                case "listheader":
                    header = ReadItem(child);
                    break;
                case "item":
                    items.Add(ReadItem(child));
                    break;
                default:
                    Unknown(child);
                    break;
            }
        }

        return new DocumentationList(style, header, items);
    }

    /// <summary>Reads an item's term and description; an item with neither tag is all description.</summary>
    private ListItem ReadItem(Tag item)
    {
        var tags = item.Content.Select(Tag.From).OfType<Tag>().ToList();
        if (!tags.Exists(tag => tag.Name is "term" or "description"))
        {
            return new ListItem(null, OrNull(ReadBlocks(item.Content)));
        }

        List<Block> term = [];
        List<Block> description = [];
        foreach (var child in ChildTags(item))
        {
            switch (child.Name)
            {
                case "term":
                    term.AddRange(ReadBlocks(child.Content));
                    break;
                case "description":
                    description.AddRange(ReadBlocks(child.Content));
                    break;
                default:
                    Unknown(child);
                    break;
            }
        }

        return new ListItem(OrNull(term), OrNull(description));
    }

    /// <summary>The tags inside a tag that holds no text of its own.</summary>
    private IEnumerable<Tag> ChildTags(Tag parent)
    {
        foreach (var node in parent.Content)
        {
            if (Tag.From(node) is { } tag)
            {
                yield return tag;
            }
            else if (!string.IsNullOrWhiteSpace(TextOf(node)))
            {
                Report(FirstTextOf(node), $"text in <{parent.Name}> outside its tags");
            }
        }
    }

    private List<Inline> ReadInlines(Tag tag) => Trimmed([.. tag.Content.SelectMany(ReadInline)]);

    /// <summary>
    /// Reads a text or a tag in a paragraph, or gives nothing for one that is empty or that has a problem, which it
    /// reports.
    /// </summary>
    private IEnumerable<Inline> ReadInline(XmlNodeSyntax node)
    {
        if (Tag.From(node) is not { } tag)
        {
            return TextOf(node) is { Length: > 0 } text ? [new Text(Collapse(text))] : [];
        }

        switch (tag.Name)
        {
            case "c":
                return [new InlineCode(Collapse(TextOf(tag.Content, Unknown)).Trim())];
            case "b" or "strong":
                return ReadInlines(tag) is { Count: > 0 } strong ? [new Strong(strong)] : [];
            case "i" or "em":
                return ReadInlines(tag) is { Count: > 0 } emphasis ? [new Emphasis(emphasis)] : [];
            case "br":
                return [new LineBreak()];
            case "see" or "seealso" when tag["cref"] is not null:
                return TargetOf(tag) is { } target ? [new Reference(target, OrNull(ReadInlines(tag)))] : [];
            case "see" or "seealso" or "a" when tag["href"] is { } href:
                return [new Link(href, OrNull(ReadInlines(tag)))];
            case "see" when tag["langword"] is { } word:
                return [new Keyword(word)];
            case "paramref" when tag["name"] is { } name:
                return [new ParameterReference(name)];
            case "typeparamref" when tag["name"] is { } name:
                return [new TypeParameterReference(name)];
            case "see" or "seealso" or "a" or "paramref" or "typeparamref":
                Report(tag.Location, $"<{tag.Name}> names nothing");
                return [];
            default:
                Unknown(tag);
                return [];
        }
    }

    /// <summary>The value of an attribute a tag needs; when the tag lacks it, it says so and gives null.</summary>
    private string? Required(Tag tag, string attribute)
    {
        if (tag[attribute] is { } value)
        {
            return value;
        }

        Report(tag.Location, $"<{tag.Name}> has no {attribute}");
        return null;
    }

    /// <summary>Reports a tag the model has no place for, so nothing an author wrote is lost unseen.</summary>
    private void Unknown(Tag tag) =>
        Report(tag.Location, $"the reference has no place for <{tag.Name}> here: it reads {KnownTags}");

    /// <summary>The text of nodes, joined; <paramref name="unexpected"/> hears of each tag among them.</summary>
    private static string TextOf(IEnumerable<XmlNodeSyntax> nodes, Action<Tag> unexpected)
    {
        var text = new StringBuilder();
        foreach (var node in nodes)
        {
            if (Tag.From(node) is { } tag)
            {
                unexpected(tag);
            }

            text.Append(TextOf(node));
        }

        return text.ToString();
    }

    /// <summary>A text node's text with its entities decoded; a comment, and any other node, has none.</summary>
    private static string TextOf(XmlNodeSyntax node) =>
        string.Concat(
            TokensOf(node).Select(token => token.IsKind(SyntaxKind.XmlTextLiteralNewLineToken) ? "\n" : token.ValueText)
        );

    private static SyntaxTokenList TokensOf(XmlNodeSyntax node) =>
        node switch
        {
            XmlTextSyntax text => text.TextTokens,
            XmlCDataSectionSyntax data => data.TextTokens,
            _ => default,
        };

    private static Location FirstTextOf(XmlNodeSyntax node) =>
        TokensOf(node).First(token => !string.IsNullOrWhiteSpace(token.ValueText)).GetLocation();

    /// <summary>A run without the white space at its ends, as a paragraph is read.</summary>
    private static List<Inline> Trimmed(List<Inline> run)
    {
        while (run is [Text first, ..] && Trim(first.Value.TrimStart(), 0)) { }

        while (run is [.., Text last] && Trim(last.Value.TrimEnd(), run.Count - 1)) { }

        return run;

        // Whether the text was all white space, so the run has a new end to trim.
        bool Trim(string text, int index)
        {
            if (text.Length > 0)
            {
                run[index] = new Text(text);
                return false;
            }

            run.RemoveAt(index);
            return true;
        }
    }

    private static string Collapse(string text) => WhiteSpace().Replace(text, " ");

    [GeneratedRegex(@"\s+")]
    private static partial Regex WhiteSpace();

    /// <summary>An XML element, empty or not.</summary>
    private sealed record Tag(
        string Name,
        Location Location,
        SyntaxList<XmlAttributeSyntax> Attributes,
        SyntaxList<XmlNodeSyntax> Content
    )
    {
        public static Tag? From(XmlNodeSyntax node) =>
            node switch
            {
                XmlElementSyntax element => new Tag(
                    element.StartTag.Name.ToString(),
                    element.GetLocation(),
                    element.StartTag.Attributes,
                    element.Content
                ),
                XmlEmptyElementSyntax element => new Tag(
                    element.Name.ToString(),
                    element.GetLocation(),
                    element.Attributes,
                    default
                ),
                _ => null,
            };

        /// <summary>A cref written as C#, which a documentation ID isn't.</summary>
        public CrefSyntax? Cref => Attributes.OfType<XmlCrefAttributeSyntax>().FirstOrDefault()?.Cref;

        /// <summary>An attribute's value as its author wrote it, with its entities decoded.</summary>
        public string? this[string name] =>
            Attributes.FirstOrDefault(attribute => attribute.Name.ToString() == name) switch
            {
                XmlCrefAttributeSyntax cref => Written(cref.Cref.DescendantTokens()),
                XmlNameAttributeSyntax parameter => parameter.Identifier.Identifier.ValueText,
                XmlTextAttributeSyntax text => Written(text.TextTokens),
                _ => null,
            };

        private static string Written(IEnumerable<SyntaxToken> tokens) =>
            string.Concat(
                    tokens.Select(token =>
                    {
                        // The compiler reads the braces of a cref such as List{T} as angle brackets.
                        var text = token.Text is "{" or "}" ? token.Text : token.ValueText;
                        return $"{token.LeadingTrivia}{text}{token.TrailingTrivia}";
                    })
                )
                .Trim();
    }
}
