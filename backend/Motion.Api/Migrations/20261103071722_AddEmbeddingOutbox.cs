using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Motion.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddEmbeddingOutbox : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "EmbeddingOutbox",
                columns: table => new
                {
                    BlockId = table.Column<Guid>(type: "uuid", nullable: false),
                    SourceDocumentId = table.Column<string>(type: "text", nullable: false),
                    TextContent = table.Column<string>(type: "text", nullable: false),
                    UpdatedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: false),
                    QueuedAt = table.Column<DateTimeOffset>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_EmbeddingOutbox", x => x.BlockId);
                });

            migrationBuilder.CreateIndex(
                name: "IX_EmbeddingOutbox_QueuedAt",
                table: "EmbeddingOutbox",
                column: "QueuedAt");

            migrationBuilder.CreateIndex(
                name: "IX_EmbeddingOutbox_SourceDocumentId",
                table: "EmbeddingOutbox",
                column: "SourceDocumentId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "EmbeddingOutbox");
        }
    }
}
