using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SmartPoultry.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddFarmClassificationAndHatchery : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "City",
                table: "Farms",
                type: "nvarchar(100)",
                maxLength: 100,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "FarmType",
                table: "Farms",
                type: "nvarchar(16)",
                maxLength: 16,
                nullable: false,
                defaultValue: "Broiler");

            migrationBuilder.AddColumn<string>(
                name: "HatcheryDetails",
                table: "Batches",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<string>(
                name: "HatcheryName",
                table: "Batches",
                type: "nvarchar(120)",
                maxLength: 120,
                nullable: false,
                defaultValue: "");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "City",
                table: "Farms");

            migrationBuilder.DropColumn(
                name: "FarmType",
                table: "Farms");

            migrationBuilder.DropColumn(
                name: "HatcheryDetails",
                table: "Batches");

            migrationBuilder.DropColumn(
                name: "HatcheryName",
                table: "Batches");
        }
    }
}
