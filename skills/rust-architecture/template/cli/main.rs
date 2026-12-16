use app_core::{self as app, Defaults};
use clap::{Parser, Subcommand};
use std::io::{self, Write};

#[derive(Parser)]
#[command(version, color = clap::ColorChoice::Never)]
struct Cli {
    #[arg(long, global = true)]
    json: bool,
    #[arg(long, global = true)]
    quiet: bool,
    #[command(subcommand)]
    command: Command,
}

#[derive(Subcommand)]
#[allow(
    clippy::enum_variant_names,
    reason = "prefix keeps feature names like self valid"
)]
enum Command {
    // rust-architecture: commands
}

#[derive(Subcommand)]
enum Action {
    /// Show whether this feature is enabled.
    Status,
}

__MAIN__fn main() -> io::Result<()> {
    let cli = Cli::parse();
    let status = match cli.command {
        // rust-architecture: dispatch
    };
    if !cli.quiet {
        let mut out = io::stdout().lock();
        if cli.json {
            writeln!(out, "{{\"status\":\"{status}\"}}")?;
        } else {
            writeln!(out, "{status}")?;
        }
        out.flush()?;
    }
    Ok(())
}

#[test]
fn commands_are_unique() {
    use clap::CommandFactory;
    Cli::command().debug_assert();
}
