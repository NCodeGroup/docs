// Copyright © NCode Group
// SPDX-License-Identifier: Apache-2.0

namespace NCode.Fixture.Streams;

/// <summary>Members that a vault takes to write its secret to a stream.</summary>
public static class VaultStreams
{
    /// <param name="vault">The vault that holds the secret.</param>
    extension(Vault vault)
    {
        /// <summary>Writes the secret to a stream, and leaves the vault sealed.</summary>
        /// <param name="destination">The stream to write to.</param>
        public void WriteTo(Stream destination)
        {
            ArgumentNullException.ThrowIfNull(destination);

            destination.Write(vault.Span);
        }
    }
}
