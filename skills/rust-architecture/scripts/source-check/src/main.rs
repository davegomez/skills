//! Read one file from stdin without expanding macros or compiling the reviewed crate.
use std::io::{self, Read};
use std::process::ExitCode;
use syn::visit::{self, Visit};
use syn::{BinOp, Expr, Ident, Pat, Stmt};

fn path(expr: &Expr, names: &[&str]) -> bool {
    matches!(expr, Expr::Path(p) if p.qself.is_none()
        && p.path.segments.len() == names.len()
        && p.path.segments.iter().zip(names).all(|(s, name)| s.ident == *name))
}

fn spawn(expr: &Expr) -> bool {
    matches!(expr, Expr::Call(c) if path(&c.func, &["tokio", "spawn"])
        || path(&c.func, &["tokio", "task", "spawn"])
        || path(&c.func, &["tokio", "task", "spawn_blocking"]))
}

fn variable(expr: &Expr, name: &Ident) -> bool {
    matches!(expr, Expr::Path(p) if p.path.is_ident(name))
}

fn timeout_owns(expr: &Expr, handle: Option<&Ident>) -> bool {
    match expr {
        Expr::Await(e) => timeout_owns(&e.base, handle),
        Expr::MethodCall(e) => timeout_owns(&e.receiver, handle),
        Expr::Try(e) => timeout_owns(&e.expr, handle),
        Expr::If(e) => timeout_owns(&e.cond, handle),
        Expr::Match(e) => timeout_owns(&e.expr, handle),
        Expr::Call(c) if c.args.len() == 2 => {
            ["timeout", "timeout_at"]
                .iter()
                .any(|f| path(&c.func, &[f]) || path(&c.func, &["tokio", "time", f]))
                && (spawn(&c.args[1]) || handle.is_some_and(|h| variable(&c.args[1], h)))
        }
        _ => false,
    }
}

// A parsed NaN makes both ordered comparisons false. Inspect the first rejection
// guard only: more complex validation needs real data-flow and type information.
fn nan_guard(branch: &syn::ExprIf) -> bool {
    let Expr::Let(binding) = &*branch.cond else {
        return false;
    };
    let Pat::TupleStruct(ok) = &*binding.pat else {
        return false;
    };
    let Some(Pat::Ident(var)) = ok.elems.first() else {
        return false;
    };
    let Expr::MethodCall(call) = &*binding.expr else {
        return false;
    };
    if !ok.path.is_ident("Ok") || call.method != "parse" {
        return false;
    }
    let ty = call.turbofish.as_ref().and_then(|args| args.args.first());
    let Some(syn::GenericArgument::Type(syn::Type::Path(ty))) = ty else {
        return false;
    };
    if !ty.path.is_ident("f32") && !ty.path.is_ident("f64") {
        return false;
    }
    let Some(Stmt::Expr(Expr::If(guard), _)) = branch.then_branch.stmts.first() else {
        return false;
    };
    let Expr::Binary(test) = &*guard.cond else {
        return false;
    };
    let comparison = |side: &Expr| {
        let Expr::Binary(cmp) = side else {
            return false;
        };
        matches!(
            cmp.op,
            BinOp::Lt(_) | BinOp::Le(_) | BinOp::Gt(_) | BinOp::Ge(_)
        ) && variable(&cmp.left, &var.ident)
    };
    matches!(test.op, BinOp::Or(_)) && comparison(&test.left) && comparison(&test.right)
}

#[derive(Default)]
struct Review {
    discarded: bool,
    timeout: bool,
    nan: bool,
}

impl<'ast> Visit<'ast> for Review {
    fn visit_block(&mut self, block: &'ast syn::Block) {
        // Only link adjacent statements in one lexical block, never names across scopes.
        let mut previous = None;
        for stmt in &block.stmts {
            let prior = previous.take();
            match stmt {
                Stmt::Local(local) => {
                    let Some(init) = &local.init else { continue };
                    self.timeout |= timeout_owns(&init.expr, prior);
                    if spawn(&init.expr) {
                        match &local.pat {
                            Pat::Wild(_) => self.discarded = true,
                            Pat::Ident(var) => previous = Some(&var.ident),
                            _ => (),
                        }
                    }
                }
                Stmt::Expr(expr, semi) => {
                    self.timeout |= timeout_owns(expr, prior);
                    self.discarded |= semi.is_some() && spawn(expr);
                    if let Expr::Call(c) = expr {
                        let drop_call =
                            path(&c.func, &["drop"]) || path(&c.func, &["std", "mem", "drop"]);
                        self.discarded |= drop_call && c.args.first().is_some_and(spawn);
                    }
                }
                _ => (),
            }
        }
        visit::visit_block(self, block);
    }

    fn visit_expr_if(&mut self, branch: &'ast syn::ExprIf) {
        self.nan |= nan_guard(branch);
        visit::visit_expr_if(self, branch);
    }
}

fn main() -> ExitCode {
    let mut code = String::new();
    if io::stdin().read_to_string(&mut code).is_err() {
        return ExitCode::FAILURE;
    }
    let Ok(file) = syn::parse_file(&code) else {
        return ExitCode::FAILURE;
    };
    let mut review = Review::default();
    review.visit_file(&file);
    if review.discarded {
        println!("discarded_spawn");
    }
    if review.timeout {
        println!("timeout_owns_task");
    }
    if review.nan {
        println!("nan_guard");
    }
    ExitCode::SUCCESS
}
