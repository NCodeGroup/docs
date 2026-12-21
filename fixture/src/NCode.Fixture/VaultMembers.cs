// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

using System.Security.Cryptography;

namespace NCode.Fixture;

/// <summary>Members that vaults and spans take from extension blocks.</summary>
public static class VaultMembers
{
    /// <param name="vault">The vault the member reads.</param>
    extension(Vault vault)
    {
        /// <summary>Whether the vault holds no bytes.</summary>
        public bool IsEmpty => vault.Length == 0;

        /// <summary>Copies the secret into a span, which the caller then owns and zeroes.</summary>
        /// <param name="destination">Where the bytes go. It is at least as long as the vault.</param>
        /// <exception cref="ArgumentException"><paramref name="destination"/> is shorter than the vault.</exception>
        public void CopyTo(Span<byte> destination) => vault.Span.CopyTo(destination);
    }

    extension(Vault)
    {
        /// <summary>The length of a key, in bytes.</summary>
        public static int KeyLength => 32;

        /// <summary>Rents a vault as long as a key, filled with random bytes.</summary>
        /// <returns>The vault that holds the key.</returns>
        public static Vault RentKey()
        {
            var vault = Vault.Rent(Vault.KeyLength, out var key);
            RandomNumberGenerator.Fill(key);
            return vault;
        }

        /// <summary>Seals the bytes of one vault, then the other, in a new one.</summary>
        /// <param name="left">The vault whose bytes come first.</param>
        /// <param name="right">The vault whose bytes come last.</param>
        /// <returns>A vault as long as both together.</returns>
        public static Vault operator +(Vault left, Vault right)
        {
            var vault = Vault.Rent(left.Length + right.Length, out var span);
            left.Span.CopyTo(span);
            right.Span.CopyTo(span[left.Length..]);
            return vault;
        }
    }

    /// <typeparam name="T">The type of the values.</typeparam>
    /// <param name="values">The values to count.</param>
    extension<T>(ReadOnlySpan<T> values)
        where T : unmanaged, IEquatable<T>
    {
        /// <summary>Counts the values that equal one value.</summary>
        /// <param name="value">The value to count.</param>
        /// <returns>The number of equal values.</returns>
        public int CountOf(T value)
        {
            var count = 0;
            foreach (var candidate in values)
            {
                if (candidate.Equals(value))
                {
                    count++;
                }
            }

            return count;
        }
    }
}
