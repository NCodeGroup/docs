// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

namespace NCode.Docs.Extractor.Tests;

/// <summary>The model holds what a reader of the package can use, and nothing the compiler adds.</summary>
public class ApiTests
{
    [Fact]
    public void Model_HoldsWhatAReaderCanUse()
    {
        using var sources = new Sources(
            """
            /// <summary>x</summary>
            public class Open
            {
                static Open() { }
                ~Open() { }
                private int Private => 1;
                internal int Internal => 1;
                private protected int Both => 1;
                /// <summary>x</summary>
                protected int Protected => 1;
                /// <summary>x</summary>
                protected internal int Either => 1;
                /// <summary>x</summary>
                protected class Nested;
                private class Hidden { public int Size => 1; }
            }

            /// <summary>x</summary>
            public sealed class Closed : Open
            {
                private protected int Mine => 1;
            }

            /// <summary>x</summary>
            public record Entry;

            internal class Internal { public class Nested; }
            """
        );

        var types = sources.Read();

        Assert.Equal(["Closed", "Entry", "Nested", "Open"], types.Keys.Order(StringComparer.Ordinal));
        Assert.Equal(["Protected", "Either"], (types["Open"].Members ?? []).Select(member => member.Name));
        Assert.Equal("T:Open", types["Nested"].ContainingType);
        Assert.Null(types["Closed"].Members);
        Assert.Equal("Open", Assert.Single(types["Closed"].BaseType ?? []).Text);
        Assert.Null(types["Entry"].Members);
        Assert.Null(types["Entry"].Interfaces);
    }

    [Fact]
    public void Kind_NamesEachKindOfType()
    {
        using var sources = new Sources(
            """
            /// <summary>x</summary>
            public class A;
            /// <summary>x</summary>
            public struct B;
            /// <summary>x</summary>
            public record C;
            /// <summary>x</summary>
            public record struct D;
            /// <summary>x</summary>
            public interface E;
            /// <summary>x</summary>
            public enum F;
            /// <summary>x</summary>
            public delegate void G();
            """
        );

        Assert.Equal(
            ["class", "struct", "record", "record struct", "interface", "enum", "delegate"],
            sources.Read().OrderBy(type => type.Key).Select(type => type.Value.Kind)
        );
    }

    [Fact]
    public void ExtensionBlock_IsAnEntryOfItsOwn()
    {
        using var sources = new Sources(
            """
            /// <summary>x</summary>
            public static class A
            {
                /// <summary>For text.</summary>
                /// <param name="text">The text.</param>
                extension(ref readonly System.ReadOnlyMemory<char> text)
                {
                    /// <summary>x</summary>
                    public int Size => text.Length;
                }

                extension(string)
                {
                    internal static int Hidden => 1;
                }

                /// <summary>x</summary>
                public static int Classic(this string text) => 1;
            }
            """
        );

        var type = sources.Read()["A"];

        Assert.Equal("Classic", Assert.Single(type.Members ?? []).Name);
        var block = Assert.Single(type.Extensions ?? []);
        Assert.Equal("extension(ref readonly ReadOnlyMemory<char> text)", Sources.Declared(block.Declaration));
        Assert.Equal(("text", "ref readonly"), (block.Receiver.Name, block.Receiver.Modifier));
        Assert.NotNull(block.Receiver.Documentation);
        Assert.NotNull(block.Documentation?.Summary);
        Assert.Equal("Size", Assert.Single(block.Members).Name);
    }

    [Fact]
    public void PrimaryConstructor_TakesTheTypesDocumentation()
    {
        using var sources = new Sources(
            """
            /// <summary>A type.</summary>
            /// <param name="Size">The size.</param>
            public record A(int Size);
            """
        );

        var members = sources.Read()["A"].Members ?? [];

        Assert.Equal(["constructor", "property"], members.Select(member => member.Kind));
        Assert.All(members, member => Assert.NotNull(member.Documentation.Summary));
        Assert.NotNull(Assert.Single(members[0].Parameters ?? []).Documentation);
    }

    [Fact]
    public void PartialDeclarations_AreOneEntry()
    {
        using var sources = new Sources(
            "public partial class A { /// <summary>x</summary>\npublic partial int M(); }",
            "/// <summary>A type.</summary>\npublic partial class A {\npublic partial int M() => 1;\n/// <summary>x</summary>\npublic int B, C; }"
        );

        var type = sources.Read()["A"];

        Assert.Equal(new Source("File2.cs", 2, 5), type.Source);
        Assert.Equal(
            [("M", "File1.cs", 2), ("B", "File2.cs", 5), ("C", "File2.cs", 5)],
            (type.Members ?? []).Select(member => (member.Name, member.Source.File, member.Source.FirstLine))
        );
    }

    [Fact]
    public void Markers_SayWhatIsObsoleteOrExperimental()
    {
        using var sources = new Sources(
            """
            /// <summary>x</summary>
            [System.Obsolete]
            public class A;

            /// <summary>x</summary>
            [System.Diagnostics.CodeAnalysis.Experimental("X001", Message = "Soon.")]
            public class B;
            """
        );

        var types = sources.Read();

        Assert.Equal(new Obsolete(null, null), types["A"].Obsolete);
        Assert.Equal(new Experimental("X001", "Soon."), types["B"].Experimental);
    }

    [Fact]
    public void PublicMemberWithoutSummary_StopsTheExtractor()
    {
        using var sources = new Sources(
            """
            /// <summary>x</summary>
            public static class A
            {
                public static void Run(int count, out string name) => name = "";

                extension(string text)
                {
                    public int Size => 1;
                }
            }

            /// <summary>x</summary>
            public record B(int Size);

            /// <summary>x</summary>
            public enum C { D }
            """
        );

        Assert.Equal(
            [
                "File1.cs:4: the public member 'A.Run(int, out string)' has no <summary>",
                "File1.cs:8: the public member 'A.extension(string).Size' has no <summary>",
                "File1.cs:13: the public member 'B.Size' has no <param name=\"Size\">",
                "File1.cs:16: the public member 'C.D' has no <summary>",
            ],
            sources.Fail()
        );
    }

    [Fact]
    public void TypeOutsideTheRepository_StopsTheExtractor()
    {
        using var sources = new Sources().Add(
            "Generated.cs",
            "/// <summary>x</summary>\npublic class A;",
            onDisk: false
        );

        Assert.Equal(
            "Generated.cs: 'A' is public, and no file of the repository declares it, so its reference has no source to link",
            Assert.Single(sources.Fail())
        );
    }
}
