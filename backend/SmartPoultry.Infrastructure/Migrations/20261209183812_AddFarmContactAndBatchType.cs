using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace SmartPoultry.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddFarmContactAndBatchType : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "ContactNumber",
                table: "Farms",
                type: "nvarchar(40)",
                maxLength: 40,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "BirdType",
                table: "Batches",
                type: "nvarchar(16)",
                maxLength: 16,
                nullable: false,
                defaultValue: "Broiler");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "ContactNumber",
                table: "Farms");

            migrationBuilder.DropColumn(
                name: "BirdType",
                table: "Batches");
        }
    }
}
