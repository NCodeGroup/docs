// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

namespace NCode.Docs.Extractor.Tests;

/// <summary>Each declaration in the model is the one C# writes, without what a reader can't see.</summary>
public class DeclarationTests
{
    [Theory]
    [InlineData("public class A;", "public class A")]
    [InlineData("public static class A;", "public static class A")]
    [InlineData("public abstract class A;", "public abstract class A")]
    [InlineData("public sealed class A(int size);", "public sealed class A(int size)")]
    [InlineData("public struct A;", "public struct A")]
    [InlineData("public readonly ref struct A;", "public readonly ref struct A")]
    [InlineData(
        "/// <param name=\"Size\">x</param>\npublic readonly record struct A(int Size);",
        "public readonly record struct A(int Size)"
    )]
    [InlineData("public record A;", "public record A")]
    [InlineData("public interface A<in TIn, out TOut>;", "public interface A<in TIn, out TOut>")]
    [InlineData("[System.Flags] public enum A : byte { }", "[Flags]\npublic enum A : byte")]
    [InlineData(
        "public class A<T> : System.Exception, System.IEquatable<A<T>?> where T : class?, System.IDisposable, new() { "
            + "/// <summary>x</summary>\npublic bool Equals(A<T>? other) => false; }",
        "public class A<T> : Exception, IEquatable<A<T>?>\n    where T : class?, IDisposable, new()"
    )]
    [InlineData("public delegate ref readonly int A(in int left);", "public delegate ref readonly int A(in int left);")]
    [InlineData(
        "public delegate T A<T, U>(U value) where T : struct where U : notnull;",
        "public delegate T A<T, U>(U value)\n    where T : struct\n    where U : notnull;"
    )]
    [InlineData("public class A : I;\ninternal interface I;", "public class A")]
    public void Type_IsDeclaredAsWritten(string source, string expected)
    {
        using var sources = new Sources($"/// <summary>A type.</summary>\n{source}");

        Assert.Equal(expected, Sources.Declared(sources.Read()["A"].Declaration));
    }

    [Theory]
    [InlineData("public A(string? name) { }", "public A(string? name);", "constructor", "A")]
    [InlineData("public const string Name = \"a\\\"b\";", "public const string Name = \"a\\\"b\";", "field", "Name")]
    [InlineData(
        "public const System.DayOfWeek Day = System.DayOfWeek.Friday;",
        "public const DayOfWeek Day = DayOfWeek.Friday;",
        "field",
        "Day"
    )]
    [InlineData("public static readonly int[] Sizes = [];", "public static readonly int[] Sizes;", "field", "Sizes")]
    [InlineData(
        "public required int Size { get; init; }",
        "public required int Size { get; init; }",
        "property",
        "Size"
    )]
    [InlineData("public int Size { get; private set; }", "public int Size { get; }", "property", "Size")]
    [InlineData(
        "public int Size { get; protected set; }",
        "public int Size { get; protected set; }",
        "property",
        "Size"
    )]
    [InlineData("protected virtual int Size => 1;", "protected virtual int Size { get; }", "property", "Size")]
    [InlineData(
        "public int this[int row, int column] => 1;",
        "public int this[int row, int column] { get; }",
        "indexer",
        "this"
    )]
    [InlineData(
        "public event System.Action? Done { add { } remove { } }",
        "public event Action? Done;",
        "event",
        "Done"
    )]
    [InlineData(
        "public override string ToString() => \"\";",
        "public override string ToString();",
        "method",
        "ToString"
    )]
    [InlineData(
        "public T Make<T>(ref T value, params int[] sizes) where T : unmanaged => value;",
        "public T Make<T>(ref T value, params int[] sizes)\n    where T : unmanaged;",
        "method",
        "Make"
    )]
    [InlineData(
        "public void Wait(System.DayOfWeek day = System.DayOfWeek.Friday, bool all = true, System.TimeSpan limit = default) { }",
        "public void Wait(DayOfWeek day = DayOfWeek.Friday, bool all = true, TimeSpan limit = default);",
        "method",
        "Wait"
    )]
    [InlineData(
        "[return: System.Diagnostics.CodeAnalysis.NotNullIfNotNull(nameof(name))] public string? Trim(string? name) => name;",
        "[return: NotNullIfNotNull(nameof(name))]\npublic string? Trim(string? name);",
        "method",
        "Trim"
    )]
    [InlineData(
        "public static A operator -(A value) => value;",
        "public static A operator -(A value);",
        "operator",
        "operator -"
    )]
    [InlineData(
        "public static explicit operator int(A value) => 1;",
        "public static explicit operator int(A value);",
        "operator",
        "explicit operator int"
    )]
    public void Member_IsDeclaredAsWritten(string source, string expected, string kind, string name)
    {
        using var sources = new Sources(
            $"/// <summary>A type.</summary>\npublic class A {{\n/// <summary>A member.</summary>\n{source}\n}}"
        );

        var member = Assert.Single(sources.Read()["A"].Members ?? []);

        Assert.Equal((expected, kind, name), (Sources.Declared(member.Declaration), member.Kind, member.Name));
    }

    [Fact]
    public void InterfaceMember_IsDeclaredWithoutPublic()
    {
        using var sources = new Sources(
            """
            /// <summary>A type.</summary>
            public interface A<T> where T : A<T>
            {
                /// <summary>x</summary>
                static abstract int Size { get; }
                /// <summary>x</summary>
                static abstract T operator +(T left, T right);
                /// <summary>x</summary>
                static virtual int Rank => 1;
                /// <summary>x</summary>
                static int Zero() => 0;
                /// <summary>x</summary>
                int Count => 1;
                /// <summary>x</summary>
                sealed int Twice() => 2;
                /// <summary>x</summary>
                protected int Hidden => 2;
                /// <summary>x</summary>
                const int Most = 3;
            }
            """
        );

        Assert.Equal(
            [
                "static abstract int Size { get; }",
                "static abstract T operator +(T left, T right);",
                "static virtual int Rank { get; }",
                "static int Zero();",
                "int Count { get; }",
                "sealed int Twice();",
                "protected int Hidden { get; }",
                "const int Most = 3;",
            ],
            (sources.Read()["A"].Members ?? []).Select(member => Sources.Declared(member.Declaration))
        );
    }

    [Fact]
    public void Declaration_LeavesOutTheAttributesAReaderCannotSee()
    {
        using var sources = new Sources(
            """
            using System;
            using System.Diagnostics;

            [Conditional("NEVER")]
            internal sealed class HiddenAttribute : Attribute;

            /// <summary>Compiled for an analyzer alone.</summary>
            [Conditional("NEVER")]
            public sealed class ForAnalyzersAttribute : Attribute;

            /// <summary>A type.</summary>
            [Hidden, ForAnalyzers, CLSCompliant(false)]
            [Obsolete("Use " + nameof(Exception) + ".", error: true)]
            public class A;
            """
        );

        var type = sources.Read()["A"];

        Assert.Equal(
            "[CLSCompliant(false)]\n[Obsolete(\"Use \" + nameof(Exception) + \".\", error: true)]\npublic class A",
            Sources.Declared(type.Declaration)
        );
        Assert.Equal(new Obsolete("Use Exception.", true), type.Obsolete);
    }

    [Fact]
    public void Parts_NameTheTypesTheyLinkTo()
    {
        using var sources = new Sources(
            """
            /// <summary>A type.</summary>
            public class A
            {
                /// <summary>A nested type.</summary>
                public class B;

                /// <summary>A member.</summary>
                public System.Collections.Generic.List<B> All(int count = 3) => [];
            }
            """
        );

        var member = Assert.Single(sources.Read()["A"].Members ?? []);

        Assert.Equal(
            [
                new Part("keyword", "public"),
                new Part("text", " "),
                new Part("name", "List", "T:System.Collections.Generic.List`1"),
                new Part("text", "<"),
                new Part("name", "A", "T:A"),
                new Part("text", "."),
                new Part("name", "B", "T:A.B"),
                new Part("text", "> "),
                new Part("name", "All"),
                new Part("text", "("),
                new Part("keyword", "int"),
                new Part("text", " count = "),
                new Part("literal", "3"),
                new Part("text", ");"),
            ],
            member.Declaration[0]
        );
    }

    [Theory]
    [InlineData("in int a", "in")]
    [InlineData("ref readonly int a", "ref readonly")]
    [InlineData("scoped System.Span<int> a", "scoped")]
    [InlineData("out int a", "out")]
    [InlineData("params int[] a", "params")]
    [InlineData("this int a", "this")]
    [InlineData("int a", null)]
    public void Parameter_HasTheWordsBeforeItsType(string parameter, string? modifier)
    {
        using var sources = new Sources(
            $"/// <summary>A type.</summary>\npublic static class A {{\n/// <summary>x</summary>\npublic static void M({parameter}) {{ {(modifier == "out" ? "a = 1;" : "")} }}\n}}"
        );

        var member = Assert.Single(sources.Read()["A"].Members ?? []);

        Assert.Equal(modifier, Assert.Single(member.Parameters ?? []).Modifier);
    }
}
