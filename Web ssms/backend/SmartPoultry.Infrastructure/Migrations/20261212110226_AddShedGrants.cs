using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SmartPoultry.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddShedGrants : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "ShedGrants",
                columns: table => new
                {
                    ShedId = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    Uid = table.Column<string>(type: "nvarchar(64)", maxLength: 64, nullable: false),
                    IsActive = table.Column<bool>(type: "bit", nullable: false),
                    UpdatedAt = table.Column<DateTime>(type: "datetime2", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_ShedGrants", x => new { x.ShedId, x.Uid });
                    table.ForeignKey(
                        name: "FK_ShedGrants_Sheds_ShedId",
                        column: x => x.ShedId,
                        principalTable: "Sheds",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_ShedGrants_Users_Uid",
                        column: x => x.Uid,
                        principalTable: "Users",
                        principalColumn: "Uid",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_ShedGrants_Uid",
                table: "ShedGrants",
                column: "Uid");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "ShedGrants");
        }
    }
}
