// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

using System.Diagnostics.CodeAnalysis;
using System.Runtime.InteropServices;

namespace NCode.Fixture;

/// <summary>Holds values of <typeparamref name="T"/> in a vault.</summary>
/// <typeparam name="T">The type of the values.</typeparam>
/// <param name="vault">The vault that holds the values, which the typed vault owns.</param>
public sealed class TypedVault<T>(Vault vault) : IDisposable
    where T : unmanaged, IEquatable<T>
{
    /// <summary>The number of values the vault holds.</summary>
    public int Count => MemoryMarshal.Cast<byte, T>(vault.Span).Length;

    /// <summary>The value at an index.</summary>
    /// <param name="index">The zero-based index.</param>
    public ref T this[int index] => ref MemoryMarshal.Cast<byte, T>(vault.Span)[index];

    /// <summary>Looks for a value.</summary>
    /// <param name="value">The value to look for, or <see langword="null"/> for the first one.</param>
    /// <param name="found">The value found.</param>
    /// <param name="start">The index the search starts at.</param>
    /// <returns><see langword="true"/> when the vault holds the value.</returns>
    public bool TryFind(T? value, [NotNullWhen(true)] out T? found, int start = 0)
    {
        for (var index = start; index < Count; index++)
        {
            if (value is null || this[index].Equals(value.Value))
            {
                found = this[index];
                return true;
            }
        }

        found = null;
        return false;
    }

    /// <summary>Disposes the vault that holds the values.</summary>
    public void Dispose() => vault.Dispose();
}
