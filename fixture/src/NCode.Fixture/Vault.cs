// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

using System.Security.Cryptography;

namespace NCode.Fixture;

/// <summary>Holds a secret in a pinned buffer and zeroes it when it is disposed.</summary>
/// <remarks>
/// A vault is sealed from <see cref="Rent(int, out Span{byte})"/> until <see cref="Dispose"/>:
/// <list type="bullet">
/// <item><description>the buffer never moves, so no stale copy of the secret is left behind;</description></item>
/// <item><description><c>Dispose</c> zeroes every byte.</description></item>
/// </list>
/// <para>It is not safe for concurrent use.</para>
/// </remarks>
/// <example>
/// Rent a vault for a key:
/// <code language="csharp">
/// using var vault = Vault.Rent(32, out var key);
/// if (vault.Length &lt; 32)
/// {
///     return;
/// }
/// </code>
/// </example>
/// <seealso href="/concepts/how-sealing-works/"/>
/// <seealso cref="TypedVault{T}">A vault of values</seealso>
public sealed class Vault : IDisposable
{
    /// <summary>The largest vault, in bytes.</summary>
    public const int MaxLength = 1 << 20;

    private readonly byte[] buffer;

    private Vault(int length)
    {
        buffer = GC.AllocateArray<byte>(length, pinned: true);
        IsSealed = true;
    }

    /// <summary>Whether the vault holds its secret: <see langword="false"/> once it is disposed.</summary>
    /// <value><see langword="true"/> until <see cref="Dispose"/>.</value>
    public bool IsSealed { get; private set; }

    /// <summary>The number of bytes the vault holds.</summary>
    public int Length => buffer.Length;

    /// <summary>The secret's bytes.</summary>
    /// <exception cref="ObjectDisposedException">The vault is disposed.</exception>
    public Span<byte> Span
    {
        get
        {
            ObjectDisposedException.ThrowIf(!IsSealed, this);
            return buffer;
        }
    }

    /// <summary>Rents a pinned buffer and hands it out as a span.</summary>
    /// <param name="length">The number of bytes, at most <see cref="MaxLength"/>.</param>
    /// <param name="span">The buffer, all zeros.</param>
    /// <returns>The vault that zeroes the buffer.</returns>
    /// <exception cref="ArgumentOutOfRangeException">
    /// <paramref name="length"/> is negative, or more than <see cref="MaxLength"/>.
    /// </exception>
    public static Vault Rent(int length, out Span<byte> span)
    {
        ArgumentOutOfRangeException.ThrowIfNegative(length);
        ArgumentOutOfRangeException.ThrowIfGreaterThan(length, MaxLength);

        var vault = new Vault(length);
        span = vault.buffer;
        return vault;
    }

    /// <summary>Moves memory the caller owns into a vault, and zeroes the caller's.</summary>
    /// <param name="span">The bytes to seal.</param>
    /// <returns>The vault that holds the bytes.</returns>
    public static Vault Wrap(Span<byte> span)
    {
        var vault = Rent(span.Length, out var sealedSpan);
        span.CopyTo(sealedSpan);
        CryptographicOperations.ZeroMemory(span);
        return vault;
    }

    /// <summary>Zeroes the buffer. Disposing a vault again does nothing.</summary>
    public void Dispose()
    {
        CryptographicOperations.ZeroMemory(buffer);
        IsSealed = false;
    }
}
