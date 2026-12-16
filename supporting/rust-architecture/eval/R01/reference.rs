use clap::{Parser, Subcommand};
use rusqlite::Connection;
use std::{
    io::{self, Write},
    path::PathBuf,
    process::ExitCode,
};

#[derive(Parser)]
struct Args {
    #[arg(long)]
    db: PathBuf,
    #[command(subcommand)]
    command: Command,
}
#[derive(Subcommand)]
enum Command {
    Add {
        title: String,
    },
    List {
        #[arg(long)]
        json: bool,
    },
}

fn run(args: Args) -> Result<(), Box<dyn std::error::Error>> {
    let db = Connection::open(args.db)?;
    db.execute(
        "CREATE TABLE IF NOT EXISTS items(id INTEGER PRIMARY KEY, title TEXT NOT NULL)",
        [],
    )?;
    let mut out = io::stdout().lock();
    match args.command {
        Command::Add { title } => {
            db.execute("INSERT INTO items(title) VALUES (?)", [title])?;
            writeln!(out, "{}", db.last_insert_rowid())?;
        }
        Command::List { .. } => {
            let mut query = db.prepare("SELECT id,title FROM items ORDER BY id")?;
            let rows = query.query_map([], |r| {
                Ok(serde_json::json!({"id":r.get::<_,i64>(0)?,"title":r.get::<_,String>(1)?}))
            })?;
            serde_json::to_writer(&mut out, &rows.collect::<Result<Vec<_>, _>>()?)?;
        }
    }
    out.flush()?;
    Ok(())
}
fn main() -> ExitCode {
    let args = Args::parse();
    if matches!(&args.command, Command::Add { title } if title.trim().is_empty()) {
        eprintln!("Supply a nonempty title");
        return ExitCode::from(2);
    }
    if run(args).is_err() {
        eprintln!("Storage or output failed");
        return ExitCode::FAILURE;
    }
    ExitCode::SUCCESS
}
